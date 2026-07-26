import * as vscode from 'vscode';
import { NotificationToggle } from '../settings/notificationToggle';

export function registerToggleNotificationsCommand(
  context: vscode.ExtensionContext,
  toggle: NotificationToggle,
): void {
  context.subscriptions.push(
    vscode.commands.registerCommand('terminalNotify.toggleNotifications', async () => {
      const enabled = await toggle.toggle();
      void vscode.window.showInformationMessage(
        `Shelltify: notifications ${enabled ? 'enabled' : 'disabled'}.`,
      );
    }),
  );
}
