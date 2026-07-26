import * as vscode from 'vscode';
import { CommandExecutionRecord, ExecutionStatus } from '../models/execution';
import { TerminalNotifySettings } from '../settings/configuration';
import { formatDuration } from '../utils/duration';
import { Logger } from '../utils/logger';
import { SoundService, isWindowUnfocused } from './soundService';
import { NativeNotifier } from './nativeNotifier';

type NotificationKind = 'success' | 'failure' | 'cancelled' | 'unknown';

const ACTION_OPEN_TERMINAL = 'Open Terminal';
const ACTION_COPY_COMMAND = 'Copy Command';
const ACTION_DISMISS = 'Dismiss';

export class NotificationService {
  constructor(
    private readonly logger: Logger,
    private readonly defaultIconPath?: string,
    private readonly nativeIconPaths?: { success?: string; failure?: string; cancelled?: string; unknown?: string },
    private readonly sound: SoundService = new SoundService(logger),
    private readonly native: NativeNotifier = new NativeNotifier(logger, defaultIconPath),
  ) {}

  async notify(
    record: CommandExecutionRecord,
    terminal: vscode.Terminal,
    settings: TerminalNotifySettings,
  ): Promise<void> {
    const kind = this.classify(record);
    if (!kind) {
      return;
    }

    const message = this.buildMessage(kind, record, settings);

    if (settings.enableSound) {
      this.logger.info(`Sound channel: playing notification sound for "${record.commandLine}".`);
      this.sound.play(settings);
    } else {
      this.logger.debug(`Sound channel: skipped — enableSound is off.`);
    }

    if (settings.nativeNotifications) {
      if (isWindowUnfocused()) {
        this.logger.info(`Native channel: raising OS notification for "${record.commandLine}".`);
        const iconPath = this.resolveNativeIconPath(kind);
        this.native.notify('Shelltify', message, settings.autoDismissSeconds, iconPath);
      } else {
        this.logger.info(
          `Native channel: skipped for "${record.commandLine}" — the VS Code window is currently focused.`,
        );
      }
    } else {
      this.logger.debug('Native channel: skipped — nativeNotifications is off.');
    }

    if (!this.isPopupEnabled(kind, settings)) {
      this.logger.info(
        `Popup channel: suppressed for "${record.commandLine}" — ${this.popupSettingName(kind)} is disabled.`,
      );
      return;
    }

    const selection = await this.present(kind, message, settings);
    await this.handleAction(selection, record, terminal);
  }

  private resolveNativeIconPath(kind: NotificationKind): string | undefined {
    switch (kind) {
      case 'success':
        return this.nativeIconPaths?.success ?? this.defaultIconPath;
      case 'failure':
        return this.nativeIconPaths?.failure ?? this.defaultIconPath;
      case 'cancelled':
        return this.nativeIconPaths?.cancelled ?? this.defaultIconPath;
      case 'unknown':
        return this.nativeIconPaths?.unknown ?? this.defaultIconPath;
    }
  }

  private isPopupEnabled(kind: NotificationKind, settings: TerminalNotifySettings): boolean {
    switch (kind) {
      case 'success':
        return settings.enableSuccessNotification;
      case 'failure':
        return settings.enableFailureNotification;
      case 'cancelled':
        return settings.enableCancelledNotification;
      case 'unknown':
        return true;
    }
  }

  private popupSettingName(kind: NotificationKind): string {
    switch (kind) {
      case 'success':
        return 'enableSuccessNotification';
      case 'failure':
        return 'enableFailureNotification';
      case 'cancelled':
        return 'enableCancelledNotification';
      case 'unknown':
        return '(not settings-gated)';
    }
  }

  private classify(record: CommandExecutionRecord): NotificationKind | undefined {
    switch (record.status) {
      case ExecutionStatus.Success:
        return 'success';
      case ExecutionStatus.Failure:
        return 'failure';
      case ExecutionStatus.Cancelled:
        return 'cancelled';
      case ExecutionStatus.Unknown:
        return 'unknown';
      default:
        return undefined;
    }
  }

  private buildMessage(
    kind: NotificationKind,
    record: CommandExecutionRecord,
    settings: TerminalNotifySettings,
  ): string {
    const icon = { success: '✔', failure: '❌', cancelled: '⚠', unknown: '❔' }[kind];
    const verb = {
      success: 'completed',
      failure: 'failed',
      cancelled: 'cancelled',
      unknown: 'finished (exit code unknown)',
    }[kind];

    let message = `${icon} ${record.commandLine} ${verb}`;

    if (kind === 'failure' && settings.showExitCode && record.exitCode !== undefined) {
      message += ` (exit code ${record.exitCode})`;
    }

    const details: string[] = [];
    if (settings.showTerminalName) {
      details.push(record.terminal.name);
    }
    if (settings.showDuration && record.endTime !== undefined) {
      details.push(`Finished in ${formatDuration(record.endTime - record.startTime)}`);
    }

    if (details.length > 0) {
      message += ` — ${details.join(' · ')}`;
    }

    return message;
  }

  private async present(
    kind: NotificationKind,
    message: string,
    settings: TerminalNotifySettings,
  ): Promise<string | undefined> {
    const actions = [ACTION_OPEN_TERMINAL, ACTION_COPY_COMMAND, ACTION_DISMISS];

    let popup: Thenable<string | undefined>;
    switch (kind) {
      case 'success':
        popup = vscode.window.showInformationMessage(message, ...actions);
        break;
      case 'failure':
        popup = vscode.window.showErrorMessage(message, ...actions);
        break;
      case 'cancelled':
      case 'unknown':
        popup = vscode.window.showWarningMessage(message, ...actions);
        break;
    }

    if (settings.autoDismissSeconds > 0) {
      // Race the interactive popup against a timeout. If the user clicks a
      // button before the timer fires, their action wins. If the timer fires
      // first, the extension treats it as a dismiss and moves on. The popup
      // toast may linger in VS Code's notification tray (the API has no way
      // to force-close it), but that's cosmetic — actions still work if
      // clicked later, they just won't be awaited.
      const timeout = new Promise<undefined>((resolve) =>
        setTimeout(() => resolve(undefined), settings.autoDismissSeconds * 1000),
      );
      return Promise.race([popup, timeout]);
    }

    return popup;
  }

  private async handleAction(
    selection: string | undefined,
    record: CommandExecutionRecord,
    terminal: vscode.Terminal,
  ): Promise<void> {
    switch (selection) {
      case ACTION_OPEN_TERMINAL:
        terminal.show();
        break;
      case ACTION_COPY_COMMAND:
        await vscode.env.clipboard.writeText(record.commandLine);
        this.logger.debug(`Copied command to clipboard: ${record.commandLine}`);
        break;
      case ACTION_DISMISS:
      case undefined:
        break;
    }
  }
}