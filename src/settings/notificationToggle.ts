import * as vscode from 'vscode';

const STORAGE_KEY = 'terminalNotify.masterEnabled';

/**
 * A single master on/off switch for notifications, independent of
 * the per-category settings (enableSuccessNotification, etc). Bound
 * to the "Shelltify: Toggle Notifications" command. History
 * recording is unaffected by this toggle — muting notifications
 * shouldn't also blind the history/status bar.
 */
export class NotificationToggle implements vscode.Disposable {
  private readonly emitter = new vscode.EventEmitter<boolean>();
  readonly onDidChange = this.emitter.event;

  constructor(private readonly context: vscode.ExtensionContext) {}

  get enabled(): boolean {
    return this.context.globalState.get<boolean>(STORAGE_KEY, true);
  }

  async toggle(): Promise<boolean> {
    const next = !this.enabled;
    await this.context.globalState.update(STORAGE_KEY, next);
    this.emitter.fire(next);
    return next;
  }

  dispose(): void {
    this.emitter.dispose();
  }
}
