import * as vscode from 'vscode';
import { CommandExecutionRecord, ExecutionStatus } from '../models/execution';
import { NotificationService } from '../notifications/notificationService';
import { getSettings } from '../settings/configuration';

let testRecordCounter = 0;

function buildSyntheticRecord(status: ExecutionStatus, terminal: vscode.Terminal): CommandExecutionRecord {
  const startTime = Date.now() - 5000;
  return {
    id: `test-${++testRecordCounter}`,
    terminal: { id: 'test-terminal', name: terminal.name, shellType: undefined },
    commandLine: status === ExecutionStatus.Success ? 'npm run build' : 'docker compose build',
    startTime,
    endTime: Date.now(),
    exitCode: status === ExecutionStatus.Success ? 0 : 1,
    status,
  };
}

function resolveTerminal(): vscode.Terminal {
  return vscode.window.activeTerminal ?? vscode.window.createTerminal('Shelltify');
}

export function registerTestNotificationCommands(
  context: vscode.ExtensionContext,
  notificationService: NotificationService,
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('terminalNotify.testSuccessNotification', async () => {
      const terminal = resolveTerminal();
      const record = buildSyntheticRecord(ExecutionStatus.Success, terminal);
      await notificationService.notify(record, terminal, getSettings());
    }),
    vscode.commands.registerCommand('terminalNotify.testFailureNotification', async () => {
      const terminal = resolveTerminal();
      const record = buildSyntheticRecord(ExecutionStatus.Failure, terminal);
      await notificationService.notify(record, terminal, getSettings());
    }),
  );
}
