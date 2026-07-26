import * as vscode from 'vscode';
import { isCommandIgnored as isCommandIgnoredPure } from '../utils/ignoreListMatcher';
import { Logger } from '../utils/logger';

const SECTION = 'terminalNotify';

export type SoundType = 'system' | 'custom';

export interface TerminalNotifySettings {
  readonly enableSuccessNotification: boolean;
  readonly enableFailureNotification: boolean;
  readonly enableCancelledNotification: boolean;
  readonly minimumDuration: number;
  readonly enableSound: boolean;
  readonly soundType: SoundType;
  readonly customSound: string;
  readonly ignoreCommands: readonly string[];
  readonly showDuration: boolean;
  readonly showTerminalName: boolean;
  readonly showExitCode: boolean;
  readonly nativeNotifications: boolean;
  readonly autoDismissSeconds: number;
  readonly cancelledExitCodes: readonly number[];
}

export function getSettings(scope?: vscode.ConfigurationScope): TerminalNotifySettings {
  const cfg = vscode.workspace.getConfiguration(SECTION, scope);
  return {
    enableSuccessNotification: cfg.get<boolean>('enableSuccessNotification', true),
    enableFailureNotification: cfg.get<boolean>('enableFailureNotification', true),
    enableCancelledNotification: cfg.get<boolean>('enableCancelledNotification', true),
    minimumDuration: cfg.get<number>('minimumDuration', 3),
    enableSound: cfg.get<boolean>('enableSound', false),
    soundType: cfg.get<SoundType>('soundType', 'system'),
    customSound: cfg.get<string>('customSound', ''),
    ignoreCommands: cfg.get<string[]>('ignoreCommands', []),
    showDuration: cfg.get<boolean>('showDuration', true),
    showTerminalName: cfg.get<boolean>('showTerminalName', true),
    showExitCode: cfg.get<boolean>('showExitCode', true),
    nativeNotifications: cfg.get<boolean>('nativeNotifications', false),
    autoDismissSeconds: cfg.get<number>('autoDismissSeconds', 7),
    cancelledExitCodes: cfg.get<number[]>('cancelledExitCodes', []),
  };
}

export function isCommandIgnored(
  commandLine: string,
  patterns: readonly string[],
  logger?: Logger,
): boolean {
  return isCommandIgnoredPure(commandLine, patterns, logger ? (msg) => logger.debug(msg) : undefined);
}