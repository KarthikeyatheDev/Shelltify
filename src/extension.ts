import * as vscode from 'vscode';
import { Logger } from './utils/logger';
import { NotificationService } from './notifications/notificationService';
import { TerminalListener } from './listeners/terminalListener';
import { NotificationToggle } from './settings/notificationToggle';
import { HistoryManager } from './history/historyManager';
import { StatusBarController } from './statusBar/statusBarController';
import { ShellIntegrationMonitor } from './diagnostics/shellIntegrationMonitor';
import { registerAllCommands } from './commands/index';

const OUTPUT_CHANNEL_NAME = 'Shelltify';

let logger: Logger;

/**
 * Called once when the extension activates (onStartupFinished).
 * ShellIntegrationMonitor tracks availability per terminal (not a
 * single global flag) so a cmd.exe terminal opened after a working
 * PowerShell one still gets flagged. HistoryManager persists every
 * finished command; StatusBarController surfaces a live
 * running-command count; NotificationToggle backs the master on/off
 * switch; all six Command Palette entries are registered.
 */
export function activate(context: vscode.ExtensionContext): void {
  logger = new Logger(OUTPUT_CHANNEL_NAME);
  context.subscriptions.push(logger);

  logger.info('Shelltify activating.');

  const shellIntegrationMonitor = new ShellIntegrationMonitor(context, logger);

  const defaultIconPath = vscode.Uri.joinPath(context.extensionUri, 'resources', 'logo.png').fsPath;
  const successIconPath = vscode.Uri.joinPath(context.extensionUri, 'resources', 'logo-1.png').fsPath;
  const errorIconPath = vscode.Uri.joinPath(context.extensionUri, 'resources', 'logo-2.png').fsPath;

  const toggle = new NotificationToggle(context);
  const notificationService = new NotificationService(logger, defaultIconPath, {
    success: successIconPath,
    failure: errorIconPath,
    cancelled: errorIconPath,
    unknown: defaultIconPath,
  });
  const terminalListener = new TerminalListener(logger, notificationService, toggle);
  const historyManager = new HistoryManager(context, logger);
  const statusBar = new StatusBarController(terminalListener);

  context.subscriptions.push(shellIntegrationMonitor, toggle, terminalListener, historyManager, statusBar);

  // History records every finished command, independent of whether a
  // popup notification was shown for it (TerminalListener already
  // applies ignore-list/min-duration filtering before deciding to notify).
  context.subscriptions.push(
    terminalListener.onDidEndExecution((record) => {
      void historyManager.add(record);
    }),
  );

  registerAllCommands(context, { historyManager, notificationService, toggle });

  logger.info('Shelltify activated.');
}

export function deactivate(): void {
  logger?.info('Shelltify deactivating.');
}
