import { Logger } from '../utils/logger';

type NotifierFn = (
  options: { title: string; message: string; sound?: boolean; timeout?: number; icon?: string; appID?: string },
  callback?: (err: Error | null, response?: unknown) => void,
) => void;

/**
 * Wraps `node-notifier` to raise a genuine OS-level notification
 * (Windows toast, macOS Notification Center, Linux notify-send) when
 * the VS Code window itself is unfocused/minimized and the user
 * would otherwise miss the in-editor popup.
 *
 * `node-notifier` is loaded lazily and defensively: on a platform or
 * environment where its native helper binaries aren't available
 * (e.g. a restricted CI sandbox), the whole extension must keep
 * working — native notifications should degrade to "silently skip",
 * never "crash activation".
 *
 * Every attempt is logged (request sent / succeeded / failed) at
 * info/warn level so a failure is visible in the "Shelltify"
 * output channel instead of vanishing silently — this matters
 * particularly on Windows, where the toast helper (SnoreToast) can
 * fail quietly if the app isn't registered with the OS notification
 * system, if Focus Assist is on, or if notifications are disabled
 * for it in Windows Settings.
 */
export class NativeNotifier {
  private notifyFn: NotifierFn | undefined;
  private loadAttempted = false;

  constructor(private readonly logger: Logger, private readonly iconPath?: string) {}

  notify(title: string, message: string, autoDismissSeconds?: number, iconPath?: string): void {
    const fn = this.resolve();
    if (!fn) {
      return;
    }

    const options: { title: string; message: string; sound: boolean; timeout?: number; icon?: string; appID?: string } = {
      title,
      message,
      sound: false,
      appID: 'Shelltify',
    };
    if (iconPath) {
      options.icon = iconPath;
    } else if (this.iconPath) {
      options.icon = this.iconPath;
    }
    // Best-effort: respected by node-notifier's Linux (notify-send -t) and
    // macOS backends; Windows toast duration is controlled by the OS
    // itself and ignores this, so it isn't a fix for Windows specifically.
    if (autoDismissSeconds !== undefined && autoDismissSeconds > 0) {
      options.timeout = autoDismissSeconds * 1000; // node-notifier's Linux (notify-send -t) backend expects milliseconds
    }

    try {
      fn(options, (err, response) => {
        if (err) {
          this.logger.warn(
            `Native OS notification failed: ${err.message}. On Windows this is often the SnoreToast helper being blocked — ` +
              'check Windows Settings > Notifications, and that Focus Assist is off.',
          );
        } else {
          this.logger.info(
            `Native OS notification dispatched successfully.${response ? ` Response: ${JSON.stringify(response)}` : ''}`,
          );
        }
      });
    } catch (err) {
      this.logger.error('Failed to raise native OS notification.', err);
    }
  }

  private resolve(): NotifierFn | undefined {
    if (this.loadAttempted) {
      return this.notifyFn;
    }
    this.loadAttempted = true;

    try {
      // eslint-disable-next-line @typescript-eslint/no-var-requires
      const notifier = require('node-notifier');
      this.notifyFn = notifier.notify.bind(notifier) as NotifierFn;
      this.logger.info('node-notifier loaded successfully — native OS notifications are available.');
    } catch (err) {
      this.logger.warn(
        'node-notifier is unavailable — native OS notifications will be skipped. Run `npm install` in the extension folder to enable them.',
      );
      this.logger.debug(`node-notifier load error: ${err instanceof Error ? err.message : String(err)}`);
      this.notifyFn = undefined;
    }

    return this.notifyFn;
  }
}