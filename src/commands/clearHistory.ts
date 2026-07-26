import * as vscode from 'vscode';
import { HistoryManager } from '../history/historyManager';

export function registerClearHistoryCommand(
  context: vscode.ExtensionContext,
  historyManager: HistoryManager,
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('terminalNotify.clearHistory', async () => {
      if (historyManager.getAll().length === 0) {
        void vscode.window.showInformationMessage('Shelltify: history is already empty.');
        return;
      }

      const confirm = 'Clear History';
      const selection = await vscode.window.showWarningMessage(
        'Clear all recorded Shelltify command history? This cannot be undone.',
        { modal: true },
        confirm,
      );

      if (selection === confirm) {
        await historyManager.clear();
        void vscode.window.showInformationMessage('Shelltify history cleared.');
      }
    }),
  );
}
