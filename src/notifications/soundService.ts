import { execFile } from 'child_process';
import * as vscode from 'vscode';
import { TerminalNotifySettings } from '../settings/configuration';
import { Logger } from '../utils/logger';

/**
 * Plays a short sound alongside a notification. There is no
 * cross-platform audio API in VS Code's extension surface, so this
 * shells out to a small, well-known per-OS player. Every failure is
 * caught and logged rather than surfaced to the user — a missing
 * player binary or bad custom-sound path should never break the
 * notification itself, only silence the sound.
 */
export class SoundService {
  constructor(private readonly logger: Logger) {}

  play(settings: TerminalNotifySettings): void {
    if (!settings.enableSound) {
      return;
    }

    const soundPath = settings.soundType === 'custom' ? settings.customSound.trim() : undefined;
    if (settings.soundType === 'custom' && (!soundPath || soundPath.length === 0)) {
      this.logger.warn('enableSound is on with soundType "custom" but no customSound path is configured.');
      return;
    }

    try {
      this.playForPlatform(soundPath);
    } catch (err) {
      this.logger.error('Failed to play notification sound.', err);
    }
  }

  private playForPlatform(customSoundPath: string | undefined): void {
    switch (process.platform) {
      case 'darwin': {
        const file = customSoundPath ?? '/System/Library/Sounds/Glass.aiff';
        execFile('afplay', [file], (err) => this.logIfFailed('afplay', err));
        break;
      }
      case 'win32': {
        // A custom file plays via Media.SoundPlayer. The "system"
        // default deliberately does NOT point at a hardcoded .wav
        // path — files like "Windows Notify.wav" don't actually
        // exist on modern Windows (10/11), which made this silently
        // fail before. SystemSounds.Asterisk is always available,
        // has no file dependency, and matches the user's configured
        // sound scheme.
        const psCommand = customSoundPath
          ? `(New-Object Media.SoundPlayer '${customSoundPath.replace(/'/g, "''")}').PlaySync();`
          : `[System.Media.SystemSounds]::Asterisk.Play(); Start-Sleep -Milliseconds 400;`;
        execFile('powershell', ['-NoProfile', '-Command', psCommand], (err) => this.logIfFailed('powershell', err));
        break;
      }
      default: {
        // Linux and other POSIX platforms: try paplay, then aplay, then give up loudly.
        const file = customSoundPath ?? '/usr/share/sounds/freedesktop/stereo/complete.oga';
        execFile('paplay', [file], (paErr) => {
          if (!paErr) {
            return;
          }
          execFile('aplay', [file], (apErr) => {
            if (apErr) {
              this.logger.warn(
                `Could not play notification sound — neither "paplay" nor "aplay" succeeded for "${file}".`,
              );
            }
          });
        });
        break;
      }
    }
  }

  private logIfFailed(player: string, err: Error | null): void {
    if (err) {
      this.logger.warn(`Notification sound player "${player}" exited with an error: ${err.message}`);
    } else {
      this.logger.debug(`Notification sound played via "${player}".`);
    }
  }
}

/** True when the VS Code window is not currently focused — used to gate native OS notifications. */
export function isWindowUnfocused(): boolean {
  return !vscode.window.state.focused;
}
