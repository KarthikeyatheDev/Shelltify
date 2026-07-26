import * as assert from 'assert';
import * as vscode from 'vscode';
import { TerminalListener, ShellExecutionEventSources } from '../../listeners/terminalListener';
import { CommandExecutionRecord } from '../../models/execution';
import { NotificationService } from '../../notifications/notificationService';
import { NotificationToggle } from '../../settings/notificationToggle';
import { Logger } from '../../utils/logger';

/** Minimal in-memory Memento good enough for NotificationToggle's globalState usage. */
class FakeMemento implements vscode.Memento {
  private store = new Map<string, unknown>();
  keys(): readonly string[] {
    return [...this.store.keys()];
  }
  get<T>(key: string, defaultValue?: T): T {
    return (this.store.has(key) ? this.store.get(key) : defaultValue) as T;
  }
  async update(key: string, value: unknown): Promise<void> {
    this.store.set(key, value);
  }
}

function fakeContext(): vscode.ExtensionContext {
  return { globalState: new FakeMemento() } as unknown as vscode.ExtensionContext;
}

function fakeTerminal(name: string): vscode.Terminal {
  return { name, creationOptions: {} } as unknown as vscode.Terminal;
}

function fakeStartEvent(terminal: vscode.Terminal, commandLine: string): vscode.TerminalShellExecutionStartEvent {
  return {
    terminal,
    shellIntegration: {} as vscode.TerminalShellIntegration,
    execution: { commandLine: { value: commandLine, confidence: 2, isTrusted: true } } as vscode.TerminalShellExecution,
  } as vscode.TerminalShellExecutionStartEvent;
}

function fakeEndEvent(
  terminal: vscode.Terminal,
  commandLine: string,
  exitCode: number | undefined,
): vscode.TerminalShellExecutionEndEvent {
  return {
    terminal,
    shellIntegration: {} as vscode.TerminalShellIntegration,
    execution: { commandLine: { value: commandLine, confidence: 2, isTrusted: true } } as vscode.TerminalShellExecution,
    exitCode,
  } as vscode.TerminalShellExecutionEndEvent;
}

/** Builds a fresh set of fake event sources plus fire helpers, so each test gets isolated emitters. */
function buildHarness() {
  const startEmitter = new vscode.EventEmitter<vscode.TerminalShellExecutionStartEvent>();
  const endEmitter = new vscode.EventEmitter<vscode.TerminalShellExecutionEndEvent>();
  const closeEmitter = new vscode.EventEmitter<vscode.Terminal>();

  const events: ShellExecutionEventSources = {
    onDidStart: startEmitter.event,
    onDidEnd: endEmitter.event,
    onDidCloseTerminal: closeEmitter.event,
  };

  const notifyCalls: CommandExecutionRecord[] = [];
  const notificationService = {
    notify: async (record: CommandExecutionRecord) => {
      notifyCalls.push(record);
    },
  } as unknown as NotificationService;

  const logger = new Logger('Shelltify Test');
  const toggle = new NotificationToggle(fakeContext());

  const listener = new TerminalListener(logger, notificationService, toggle, events);

  const endedRecords: CommandExecutionRecord[] = [];
  listener.onDidEndExecution((r) => endedRecords.push(r));

  return { listener, startEmitter, endEmitter, closeEmitter, notifyCalls, endedRecords, logger, toggle };
}

async function updateSetting(key: string, value: unknown): Promise<void> {
  await vscode.workspace.getConfiguration('terminalNotify').update(key, value, vscode.ConfigurationTarget.Global);
}

suite('TerminalListener', () => {
  teardown(async () => {
    // Reset any settings a test may have changed, so tests don't bleed into each other.
    await updateSetting('ignoreCommands', undefined);
    await updateSetting('minimumDuration', undefined);
  });

  test('tracks two terminals independently', async () => {
    const { startEmitter, endEmitter, endedRecords, listener } = buildHarness();
    await updateSetting('minimumDuration', 0);

    const terminalA = fakeTerminal('Terminal A');
    const terminalB = fakeTerminal('Terminal B');

    startEmitter.fire(fakeStartEvent(terminalA, 'npm run build'));
    startEmitter.fire(fakeStartEvent(terminalB, 'cargo build'));

    endEmitter.fire(fakeEndEvent(terminalA, 'npm run build', 0));
    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(endedRecords.length, 1);
    assert.strictEqual(endedRecords[0].commandLine, 'npm run build');
    assert.strictEqual(endedRecords[0].terminal.name, 'Terminal A');

    endEmitter.fire(fakeEndEvent(terminalB, 'cargo build', 1));
    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(endedRecords.length, 2);
    assert.strictEqual(endedRecords[1].terminal.name, 'Terminal B');
    assert.strictEqual(endedRecords[1].exitCode, 1);

    listener.dispose();
  });

  test('handles simultaneous commands in different terminals without cross-contamination', async () => {
    const { startEmitter, endEmitter, endedRecords, listener } = buildHarness();
    await updateSetting('minimumDuration', 0);

    const terminalA = fakeTerminal('Terminal A');
    const terminalB = fakeTerminal('Terminal B');

    startEmitter.fire(fakeStartEvent(terminalA, 'docker build .'));
    startEmitter.fire(fakeStartEvent(terminalB, 'python train.py'));
    endEmitter.fire(fakeEndEvent(terminalB, 'python train.py', 0));
    endEmitter.fire(fakeEndEvent(terminalA, 'docker build .', 0));

    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(endedRecords.length, 2);
    const byTerminal = new Map(endedRecords.map((r) => [r.terminal.name, r.commandLine]));
    assert.strictEqual(byTerminal.get('Terminal A'), 'docker build .');
    assert.strictEqual(byTerminal.get('Terminal B'), 'python train.py');

    listener.dispose();
  });

  test('records history for an ignored command but does not notify', async () => {
    const { startEmitter, endEmitter, notifyCalls, endedRecords, listener } = buildHarness();
    await updateSetting('minimumDuration', 0);
    await updateSetting('ignoreCommands', ['npm run dev']);

    const terminal = fakeTerminal('Terminal A');
    startEmitter.fire(fakeStartEvent(terminal, 'npm run dev'));
    endEmitter.fire(fakeEndEvent(terminal, 'npm run dev', 0));

    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(endedRecords.length, 1, 'ignored commands still get recorded to history');
    assert.strictEqual(notifyCalls.length, 0, 'ignored commands must not trigger a notification');

    listener.dispose();
  });

  test('suppresses notifications below the configured minimum duration', async () => {
    const { startEmitter, endEmitter, notifyCalls, endedRecords, listener } = buildHarness();
    await updateSetting('minimumDuration', 3600); // effectively "never" for a synchronous test

    const terminal = fakeTerminal('Terminal A');
    startEmitter.fire(fakeStartEvent(terminal, 'npm install'));
    endEmitter.fire(fakeEndEvent(terminal, 'npm install', 0));

    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(endedRecords.length, 1, 'history still records fast commands');
    assert.strictEqual(notifyCalls.length, 0, 'fast commands stay below the minimum duration threshold');

    listener.dispose();
  });

  test('notifies once minimum duration is zero', async () => {
    const { startEmitter, endEmitter, notifyCalls, listener } = buildHarness();
    await updateSetting('minimumDuration', 0);

    const terminal = fakeTerminal('Terminal A');
    startEmitter.fire(fakeStartEvent(terminal, 'npm install'));
    endEmitter.fire(fakeEndEvent(terminal, 'npm install', 0));

    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(notifyCalls.length, 1);
    assert.strictEqual(notifyCalls[0].commandLine, 'npm install');

    listener.dispose();
  });

  test('always notifies a failure, even below the minimum duration threshold', async () => {
    const { startEmitter, endEmitter, notifyCalls, listener } = buildHarness();
    await updateSetting('minimumDuration', 3600); // would suppress a fast success

    const terminal = fakeTerminal('Terminal A');
    startEmitter.fire(fakeStartEvent(terminal, 'docker build -t test-fail .'));
    endEmitter.fire(fakeEndEvent(terminal, 'docker build -t test-fail .', 1));

    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(notifyCalls.length, 1, 'a fast failure must still notify');
    assert.strictEqual(notifyCalls[0].status, 'failure');

    listener.dispose();
  });

  test('always notifies a cancellation, even below the minimum duration threshold', async () => {
    const { startEmitter, endEmitter, notifyCalls, listener } = buildHarness();
    await updateSetting('minimumDuration', 3600);

    const terminal = fakeTerminal('Terminal A');
    startEmitter.fire(fakeStartEvent(terminal, 'python server.py'));
    endEmitter.fire(fakeEndEvent(terminal, 'python server.py', 130));

    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(notifyCalls.length, 1, 'a fast cancellation must still notify');
    assert.strictEqual(notifyCalls[0].status, 'cancelled');

    listener.dispose();
  });

  test('always notifies when the exit code could not be determined (Unknown status)', async () => {
    const { startEmitter, endEmitter, notifyCalls, endedRecords, listener } = buildHarness();
    await updateSetting('minimumDuration', 3600);

    const terminal = fakeTerminal('Terminal A');
    startEmitter.fire(fakeStartEvent(terminal, 'docker build -t test .'));
    endEmitter.fire(fakeEndEvent(terminal, 'docker build -t test .', undefined));

    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(endedRecords[0].status, 'unknown');
    assert.strictEqual(notifyCalls.length, 1, 'an undetermined exit code must still notify, never fail silently');

    listener.dispose();
  });

  test('classifies a Ctrl+C exit code (130) as cancelled', async () => {
    const { startEmitter, endEmitter, endedRecords, listener } = buildHarness();
    await updateSetting('minimumDuration', 0);

    const terminal = fakeTerminal('Terminal A');
    startEmitter.fire(fakeStartEvent(terminal, 'python server.py'));
    endEmitter.fire(fakeEndEvent(terminal, 'python server.py', 130));

    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(endedRecords[0].status, 'cancelled');

    listener.dispose();
  });

  test('classifies Windows\' STATUS_CONTROL_C_EXIT (3221225786) as cancelled, not failed', async () => {
    const { startEmitter, endEmitter, endedRecords, listener } = buildHarness();
    await updateSetting('minimumDuration', 0);

    const terminal = fakeTerminal('Terminal A (PowerShell)');
    startEmitter.fire(fakeStartEvent(terminal, 'python server.py'));
    endEmitter.fire(fakeEndEvent(terminal, 'python server.py', 3221225786));

    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(endedRecords[0].status, 'cancelled');

    listener.dispose();
  });

  test('discards tracked state when a terminal is closed before finishing', async () => {
    const { startEmitter, closeEmitter, endEmitter, endedRecords, listener } = buildHarness();
    await updateSetting('minimumDuration', 0);

    const terminal = fakeTerminal('Terminal A');
    startEmitter.fire(fakeStartEvent(terminal, 'npm run dev'));
    closeEmitter.fire(terminal);
    // A stray end event for a closed terminal should be a no-op, not a crash.
    endEmitter.fire(fakeEndEvent(terminal, 'npm run dev', 0));

    await new Promise((r) => setTimeout(r, 10));

    assert.strictEqual(endedRecords.length, 0);

    listener.dispose();
  });
});
