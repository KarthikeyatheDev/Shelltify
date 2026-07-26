import * as assert from 'assert';
import * as vscode from 'vscode';

const EXPECTED_COMMANDS = [
  'terminalNotify.toggleNotifications',
  'terminalNotify.viewHistory',
  'terminalNotify.clearHistory',
  'terminalNotify.testSuccessNotification',
  'terminalNotify.testFailureNotification',
  'terminalNotify.openSettings',
];

suite('Extension activation', () => {
  test('activates and registers every declared command', async () => {
    const extension = vscode.extensions.getExtension('your-publisher-id.terminal-notify');
    assert.ok(extension, 'extension should be discoverable by its id');

    if (!extension!.isActive) {
      await extension!.activate();
    }

    const allCommands = await vscode.commands.getCommands(true);
    for (const id of EXPECTED_COMMANDS) {
      assert.ok(allCommands.includes(id), `expected command "${id}" to be registered`);
    }
  });

  test('default settings match package.json declarations', () => {
    const cfg = vscode.workspace.getConfiguration('terminalNotify');
    assert.strictEqual(cfg.get('enableSuccessNotification'), true);
    assert.strictEqual(cfg.get('enableFailureNotification'), true);
    assert.strictEqual(cfg.get('enableCancelledNotification'), true);
    assert.strictEqual(cfg.get('minimumDuration'), 3);
    assert.strictEqual(cfg.get('enableSound'), false);
    assert.strictEqual(cfg.get('soundType'), 'system');
    assert.deepStrictEqual(cfg.get('ignoreCommands'), []);
    assert.strictEqual(cfg.get('nativeNotifications'), false);
  });
});
