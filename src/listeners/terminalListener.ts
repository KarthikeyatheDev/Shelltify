import * as vscode from 'vscode';
import {
  CommandExecutionRecord,
  ExecutionStatus,
  SIGINT_EXIT_CODE,
  TerminalIdentity,
  WINDOWS_CTRL_C_EXIT_CODES,
} from '../models/execution';
import { NotificationService } from '../notifications/notificationService';
import { getSettings, isCommandIgnored } from '../settings/configuration';
import { NotificationToggle } from '../settings/notificationToggle';
import { Logger } from '../utils/logger';

let terminalIdCounter = 0;
const terminalIdentities = new WeakMap<vscode.Terminal, TerminalIdentity>();
let recordIdCounter = 0;

function identifyTerminal(terminal: vscode.Terminal): TerminalIdentity {
  const existing = terminalIdentities.get(terminal);
  if (existing) {
    return existing;
  }

  const identity: TerminalIdentity = {
    id: `term-${++terminalIdCounter}`,
    name: terminal.name,
    shellType: resolveShellType(terminal),
  };
  terminalIdentities.set(terminal, identity);
  return identity;
}

function resolveShellType(terminal: vscode.Terminal): string | undefined {
  const options = terminal.creationOptions;
  if ('shellPath' in options && options.shellPath) {
    const segments = options.shellPath.split(/[\\/]/);
    return segments[segments.length - 1];
  }
  return undefined;
}

export function classifyExit(exitCode: number | undefined, extraCancelledCodes: readonly number[] = []): ExecutionStatus {
  if (exitCode === undefined) {
    return ExecutionStatus.Unknown;
  }
  if (
    exitCode === SIGINT_EXIT_CODE ||
    WINDOWS_CTRL_C_EXIT_CODES.includes(exitCode) ||
    extraCancelledCodes.includes(exitCode)
  ) {
    return ExecutionStatus.Cancelled;
  }
  return exitCode === 0 ? ExecutionStatus.Success : ExecutionStatus.Failure;
}

export interface ShellExecutionEventSources {
  onDidStart: vscode.Event<vscode.TerminalShellExecutionStartEvent>;
  onDidEnd: vscode.Event<vscode.TerminalShellExecutionEndEvent>;
  onDidCloseTerminal: vscode.Event<vscode.Terminal>;
}

function defaultEventSources(): ShellExecutionEventSources {
  return {
    onDidStart: vscode.window.onDidStartTerminalShellExecution,
    onDidEnd: vscode.window.onDidEndTerminalShellExecution,
    onDidCloseTerminal: vscode.window.onDidCloseTerminal,
  };
}

/**
 * Wires up onDidStartTerminalShellExecution / onDidEndTerminalShellExecution
 * and drives the full command lifecycle. Purely event-driven — no
 * polling, no parsing of program output. The one exception is
 * watchForCtrlC below, which reads the terminal's own raw echo
 * stream (not program output) purely to catch the ^C keystroke.
 */
export class TerminalListener implements vscode.Disposable {
  private readonly runningByTerminal = new Map<vscode.Terminal, CommandExecutionRecord>();
  /**
   * Whether a Ctrl+C (^C) echo was observed in the current command's raw
   * output for a given terminal. Exit-code-based cancellation detection
   * is unreliable across shells — PowerShell in particular often leaves
   * $LASTEXITCODE untouched when a cmdlet's pipeline is interrupted.
   * Scanning for the terminal's own ^C echo works regardless of shell,
   * since it's the terminal reflecting the real keystroke.
   */
  private readonly ctrlCDetectedByTerminal = new Map<vscode.Terminal, boolean>();
  private readonly ctrlCWatchByTerminal = new Map<vscode.Terminal, Promise<void>>();
  private readonly disposables: vscode.Disposable[] = [];

  private readonly startEmitter = new vscode.EventEmitter<CommandExecutionRecord>();
  private readonly endEmitter = new vscode.EventEmitter<CommandExecutionRecord>();

  readonly onDidStartExecution = this.startEmitter.event;
  readonly onDidEndExecution = this.endEmitter.event;

  constructor(
    private readonly logger: Logger,
    private readonly notifications: NotificationService,
    private readonly toggle: NotificationToggle,
    events: ShellExecutionEventSources = defaultEventSources(),
  ) {
    this.disposables.push(
      events.onDidStart((e) => this.onStart(e)),
      events.onDidEnd((e) => this.onEnd(e)),
      events.onDidCloseTerminal((terminal) => this.onTerminalClosed(terminal)),
      this.startEmitter,
      this.endEmitter,
    );
  }

  private onStart(event: vscode.TerminalShellExecutionStartEvent): void {
    const { terminal } = event;
    const commandLine = event.execution.commandLine.value.trim();
    const identity = identifyTerminal(terminal);

    if (this.runningByTerminal.has(terminal)) {
      this.logger.warn(
        `Terminal "${identity.name}" started a new command while another was still tracked as running — replacing it. This can happen with sub-shells.`,
      );
    }

    const record: CommandExecutionRecord = {
      id: `exec-${++recordIdCounter}`,
      terminal: identity,
      commandLine: commandLine.length > 0 ? commandLine : '(unknown command)',
      startTime: Date.now(),
      endTime: undefined,
      exitCode: undefined,
      status: ExecutionStatus.Running,
    };

    this.runningByTerminal.set(terminal, record);
    this.ctrlCDetectedByTerminal.set(terminal, false);
    this.logger.debug(`Started: "${record.commandLine}" in "${identity.name}".`);
    this.startEmitter.fire(record);

    // Must call read() here (not later) to avoid missing output — see
    // TerminalShellExecution.read()'s own documentation.
    this.ctrlCWatchByTerminal.set(terminal, this.watchForCtrlC(event.execution, terminal));
  }

  private async watchForCtrlC(execution: vscode.TerminalShellExecution, terminal: vscode.Terminal): Promise<void> {
    if (typeof execution.read !== 'function') {
      return;
    }

    try {
      for await (const chunk of execution.read()) {
        if (chunk.includes('\x03') || chunk.includes('^C')) {
          this.ctrlCDetectedByTerminal.set(terminal, true);
          this.logger.debug(`Detected a Ctrl+C (^C) echo in output for terminal "${terminal.name}".`);
        }
      }
    } catch (err) {
      this.logger.debug(
        `Could not read output stream for Ctrl+C detection: ${err instanceof Error ? err.message : String(err)}`,
      );
    }
  }

  private async onEnd(event: vscode.TerminalShellExecutionEndEvent): Promise<void> {
    const { terminal } = event;
    const record = this.runningByTerminal.get(terminal);
    this.runningByTerminal.delete(terminal);

    if (!record) {
      this.logger.info(
        `Notification skipped — end event for "${event.execution.commandLine.value}" had no matching start event.`,
      );
      return;
    }

    record.endTime = Date.now();
    record.exitCode = event.exitCode;

    const settings = getSettings();
    record.status = classifyExit(event.exitCode, settings.cancelledExitCodes);

    // The output stream should finish draining around the same time the
    // command ends, but ordering isn't guaranteed — give it a brief,
    // bounded window before reading the detection flag.
    const watchPromise = this.ctrlCWatchByTerminal.get(terminal);
    if (watchPromise) {
      await Promise.race([watchPromise, new Promise<void>((resolve) => setTimeout(resolve, 300))]);
      this.ctrlCWatchByTerminal.delete(terminal);
    }

    const ctrlCDetected = this.ctrlCDetectedByTerminal.get(terminal) ?? false;
    this.ctrlCDetectedByTerminal.delete(terminal);

    if (ctrlCDetected && record.status !== ExecutionStatus.Cancelled) {
      this.logger.info(
        `Reclassifying "${record.commandLine}" as cancelled — a Ctrl+C (^C) echo was observed in its output, ` +
          `overriding the shell-reported exit code (${record.exitCode ?? 'unknown'}). ` +
          'This is the more reliable signal on shells (e.g. PowerShell) that don\'t consistently report a "killed by signal" exit code.',
      );
      record.status = ExecutionStatus.Cancelled;
    }

    const durationMs = record.endTime - record.startTime;
    this.logger.info(
      `Finished: "${record.commandLine}" in "${record.terminal.name}" — status=${record.status}, exitCode=${record.exitCode ?? 'unknown'}, duration=${durationMs}ms.`,
    );

    if (record.status === ExecutionStatus.Unknown) {
      this.logger.warn(
        `Could not determine an exit code for "${record.commandLine}" — VS Code's Shell Integration reported it as undefined. ` +
          'This happens with some Windows/PowerShell setups and with commands that draw their own terminal UI (e.g. Docker BuildKit\'s progress output). ' +
          'Shelltify will still notify for it below, but cannot say whether it succeeded or failed.',
      );
    }

    this.endEmitter.fire(record);

    if (!this.toggle.enabled) {
      this.logger.info(`Notification skipped for "${record.commandLine}" — notifications are toggled off.`);
      return;
    }

    if (isCommandIgnored(record.commandLine, settings.ignoreCommands, this.logger)) {
      this.logger.info(`Notification skipped for "${record.commandLine}" — it matches the ignore list.`);
      return;
    }

    if (record.status === ExecutionStatus.Success) {
      const minimumDurationMs = Math.max(0, settings.minimumDuration) * 1000;
      if (durationMs < minimumDurationMs) {
        this.logger.info(
          `Notification skipped for "${record.commandLine}" — duration ${durationMs}ms is below the ${minimumDurationMs}ms minimum (applies to successful commands only).`,
        );
        return;
      }
    }

    await this.notifications.notify(record, terminal, settings);
  }

  private onTerminalClosed(terminal: vscode.Terminal): void {
    this.ctrlCDetectedByTerminal.delete(terminal);
    this.ctrlCWatchByTerminal.delete(terminal);
    if (this.runningByTerminal.delete(terminal)) {
      this.logger.debug('Discarded tracked command for a terminal that was closed before it finished.');
    }
  }

  dispose(): void {
    this.runningByTerminal.clear();
    this.ctrlCDetectedByTerminal.clear();
    this.ctrlCWatchByTerminal.clear();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}