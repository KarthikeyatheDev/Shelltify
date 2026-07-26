import * as vscode from 'vscode';
import { TerminalListener } from '../listeners/terminalListener';

/**
 * Optional status bar item: "$(terminal) Running commands: N".
 * Purely derived from TerminalListener's start/end events — no
 * separate polling or state tracking. Hidden when nothing is
 * running to stay out of the way. Clicking opens the history view.
 */
export class StatusBarController implements vscode.Disposable {
  private readonly item: vscode.StatusBarItem;
  private runningCount = 0;
  private readonly disposables: vscode.Disposable[] = [];

  constructor(terminalListener: TerminalListener) {
    this.item = vscode.window.createStatusBarItem(vscode.StatusBarAlignment.Left, 100);
    this.item.command = 'terminalNotify.viewHistory';
    this.item.tooltip = 'Shelltify — click to view command history';

    this.disposables.push(
      this.item,
      terminalListener.onDidStartExecution(() => this.setRunningCount(this.runningCount + 1)),
      terminalListener.onDidEndExecution(() => this.setRunningCount(Math.max(0, this.runningCount - 1))),
    );
  }

  private setRunningCount(count: number): void {
    this.runningCount = count;
    if (count > 0) {
      this.item.text = `$(terminal) Running commands: ${count}`;
      this.item.show();
    } else {
      this.item.hide();
    }
  }

  dispose(): void {
    for (const d of this.disposables) {
      d.dispose();
    }
  }
}
