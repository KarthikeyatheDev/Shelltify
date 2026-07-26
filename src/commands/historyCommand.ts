import * as vscode from 'vscode';
import { ExecutionStatus } from '../models/execution';
import { HistoryManager } from '../history/historyManager';
import { formatDuration } from '../utils/duration';

const STATUS_ICON: Record<ExecutionStatus, string> = {
  [ExecutionStatus.Success]: '✔',
  [ExecutionStatus.Failure]: '❌',
  [ExecutionStatus.Cancelled]: '⚠',
  [ExecutionStatus.Unknown]: '❔',
  [ExecutionStatus.Running]: '⏳',
};

export function registerHistoryCommand(
  context: vscode.ExtensionContext,
  historyManager: HistoryManager,
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('terminalNotify.viewHistory', async () => {
      const records = historyManager.getAll();

      if (records.length === 0) {
        void vscode.window.showInformationMessage('Shelltify: no command history yet.');
        return;
      }

      const items: vscode.QuickPickItem[] = records.map((r) => {
        const duration = r.endTime !== undefined ? formatDuration(r.endTime - r.startTime) : 'unknown';
        const exitInfo = r.exitCode !== undefined ? `exit ${r.exitCode}` : 'exit unknown';
        return {
          label: `${STATUS_ICON[r.status]} ${r.commandLine}`,
          description: `${r.terminal.name} · ${duration} · ${exitInfo}`,
          detail: new Date(r.startTime).toLocaleString(),
        };
      });

      const selected = await vscode.window.showQuickPick(items, {
        placeHolder: `${records.length} recorded execution${records.length === 1 ? '' : 's'} — select to copy the command`,
        matchOnDescription: true,
      });

      if (selected) {
        const commandLine = selected.label.replace(/^\S+\s/, '');
        await vscode.env.clipboard.writeText(commandLine);
        void vscode.window.showInformationMessage('Command copied to clipboard.');
      }
    }),
  );
}
