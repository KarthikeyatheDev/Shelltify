import * as vscode from 'vscode';
import { HistoryManager } from '../history/historyManager';
import { NotificationService } from '../notifications/notificationService';
import { NotificationToggle } from '../settings/notificationToggle';
import { registerClearHistoryCommand } from './clearHistory';
import { registerHistoryCommand } from './historyCommand';
import { registerOpenSettingsCommand } from './openSettings';
import { registerTestNotificationCommands } from './testNotifications';
import { registerToggleNotificationsCommand } from './toggleNotifications';

export interface CommandDependencies {
  historyManager: HistoryManager;
  notificationService: NotificationService;
  toggle: NotificationToggle;
}

/** Registers all six Command Palette entries declared in package.json. */
export function registerAllCommands(context: vscode.ExtensionContext, deps: CommandDependencies): void {
  registerHistoryCommand(context, deps.historyManager);
  registerClearHistoryCommand(context, deps.historyManager);
  registerToggleNotificationsCommand(context, deps.toggle);
  registerTestNotificationCommands(context, deps.notificationService);
  registerOpenSettingsCommand(context);
}
