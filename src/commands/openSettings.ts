import * as vscode from 'vscode';

export function registerOpenSettingsCommand(context: vscode.ExtensionContext): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('shelltify.openSettings', async () => {
      await vscode.commands.executeCommand('workbench.action.openSettings', 'shelltify');
    }),
  );
}
