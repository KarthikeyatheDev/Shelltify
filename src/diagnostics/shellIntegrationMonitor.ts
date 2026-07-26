import * as vscode from 'vscode';
import { Logger } from '../utils/logger';

const POPUP_SHOWN_KEY = 'terminalNotify.shellIntegrationWarningShown';
const GRACE_PERIOD_MS = 4000;

/**
 * Watches Shell Integration availability **per terminal**, not
 * globally. A single global "have we ever seen integration" flag is
 * wrong: if PowerShell establishes integration, that must not mask a
 * cmd.exe terminal opened afterwards that never gets it — each
 * terminal's shell can behave completely differently (cmd.exe in
 * particular has much weaker Shell Integration support in VS Code
 * than bash/zsh/pwsh).
 *
 * For every terminal — open at activation or opened later — this
 * gives it a grace period to report `shellIntegration`, then logs a
 * clear per-terminal warning (always, to the output channel) if it
 * never does. A one-time popup nag is shown at most once per
 * install (via globalState), separate from the always-on logging.
 */
export class ShellIntegrationMonitor implements vscode.Disposable {
  private readonly disposables: vscode.Disposable[] = [];
  private readonly pendingTimers = new Map<vscode.Terminal, ReturnType<typeof setTimeout>>();
  private readonly confirmedIntegration = new WeakSet<vscode.Terminal>();

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly logger: Logger,
  ) {
    for (const terminal of vscode.window.terminals) {
      this.watch(terminal);
    }

    this.disposables.push(
      vscode.window.onDidOpenTerminal((terminal) => this.watch(terminal)),
      vscode.window.onDidChangeTerminalShellIntegration((e) => this.onIntegrationEstablished(e.terminal)),
      vscode.window.onDidCloseTerminal((terminal) => this.clearTimer(terminal)),
    );
  }

  private watch(terminal: vscode.Terminal): void {
    if (terminal.shellIntegration !== undefined) {
      this.onIntegrationEstablished(terminal);
      return;
    }

    const timer = setTimeout(() => this.onGracePeriodElapsed(terminal), GRACE_PERIOD_MS);
    this.pendingTimers.set(terminal, timer);
  }

  private onIntegrationEstablished(terminal: vscode.Terminal): void {
    this.clearTimer(terminal);
    if (!this.confirmedIntegration.has(terminal)) {
      this.confirmedIntegration.add(terminal);
      this.logger.info(`Shell Integration confirmed for terminal "${terminal.name}".`);
    }
  }

  private onGracePeriodElapsed(terminal: vscode.Terminal): void {
    this.pendingTimers.delete(terminal);

    if (terminal.shellIntegration !== undefined) {
      this.onIntegrationEstablished(terminal);
      return;
    }

    const looksLikeCmd = /^(cmd|command prompt)/i.test(terminal.name);
    const guidance = looksLikeCmd
      ? ' cmd.exe has limited Shell Integration support in VS Code — switching this terminal to PowerShell or a POSIX shell (bash/zsh/WSL) is the most reliable fix.'
      : ' Check View \u2192 Output \u2192 "Shelltify" for details, or see the Shell Integration docs.';

    this.logger.warn(
      `No Shell Integration detected for terminal "${terminal.name}" after ${GRACE_PERIOD_MS / 1000}s — ` +
        `Shelltify cannot track commands run in it.${guidance}`,
    );

    void this.maybeShowOnboardingPopup(terminal, looksLikeCmd);
  }

  private async maybeShowOnboardingPopup(terminal: vscode.Terminal, looksLikeCmd: boolean): Promise<void> {
    const alreadyShown = this.context.globalState.get<boolean>(POPUP_SHOWN_KEY, false);
    if (alreadyShown) {
      return;
    }

    const message = looksLikeCmd
      ? `Shelltify: "${terminal.name}" has no Shell Integration — cmd.exe has limited support in VS Code. Try PowerShell, bash, or zsh for reliable notifications.`
      : `Shelltify: no Shell Integration detected for "${terminal.name}". Notifications won't fire for commands run in it until it's enabled.`;

    const learnMore = 'Learn More';
    const dontShowAgain = "Don't Show Again";
    const selection = await vscode.window.showWarningMessage(message, learnMore, dontShowAgain);

    if (selection === learnMore) {
      void vscode.env.openExternal(vscode.Uri.parse('https://code.visualstudio.com/docs/terminal/shell-integration'));
    }

    if (selection === dontShowAgain || selection === learnMore) {
      await this.context.globalState.update(POPUP_SHOWN_KEY, true);
    }
  }

  private clearTimer(terminal: vscode.Terminal): void {
    const timer = this.pendingTimers.get(terminal);
    if (timer) {
      clearTimeout(timer);
      this.pendingTimers.delete(terminal);
    }
  }

  dispose(): void {
    for (const timer of this.pendingTimers.values()) {
      clearTimeout(timer);
    }
    this.pendingTimers.clear();
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
