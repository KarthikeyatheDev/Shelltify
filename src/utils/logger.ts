import * as vscode from 'vscode';

/**
 * Thin wrapper around a VS Code OutputChannel ("Shelltify").
 * Centralizes formatting so every log line is timestamped and
 * consistent, and so debug-level logs can be toggled without
 * touching call sites.
 */
export class Logger implements vscode.Disposable {
  private readonly channel: vscode.OutputChannel;
  private debugEnabled: boolean;

  constructor(channelName: string, debugEnabled: boolean = false) {
    this.channel = vscode.window.createOutputChannel(channelName);
    this.debugEnabled = debugEnabled;
  }

  setDebugEnabled(enabled: boolean): void {
    this.debugEnabled = enabled;
  }

  info(message: string): void {
    this.write('INFO', message);
  }

  warn(message: string): void {
    this.write('WARN', message);
  }

  error(message: string, err?: unknown): void {
    const suffix = err instanceof Error ? ` — ${err.message}` : err !== undefined ? ` — ${String(err)}` : '';
    this.write('ERROR', `${message}${suffix}`);
  }

  debug(message: string): void {
    if (this.debugEnabled) {
      this.write('DEBUG', message);
    }
  }

  show(): void {
    this.channel.show(true);
  }

  private write(level: string, message: string): void {
    const timestamp = new Date().toISOString();
    this.channel.appendLine(`[${timestamp}] [${level}] ${message}`);
  }

  dispose(): void {
    this.channel.dispose();
  }
}
