import * as vscode from 'vscode';
import { CommandExecutionRecord } from '../models/execution';
import { Logger } from '../utils/logger';

const STORAGE_KEY = 'terminalNotify.history';
const MAX_ENTRIES = 200;

/**
 * Keeps an in-memory, globalState-persisted log of every finished
 * command execution (newest first), independent of whether a popup
 * notification was actually shown for it. Capped at MAX_ENTRIES so
 * a long-running workspace doesn't grow this unbounded.
 */
export class HistoryManager implements vscode.Disposable {
  private records: CommandExecutionRecord[];
  private readonly emitter = new vscode.EventEmitter<void>();
  readonly onDidChange = this.emitter.event;

  constructor(
    private readonly context: vscode.ExtensionContext,
    private readonly logger: Logger,
  ) {
    this.records = this.context.globalState.get<CommandExecutionRecord[]>(STORAGE_KEY, []);
  }

  /** Newest-first, read-only view of the history. */
  getAll(): readonly CommandExecutionRecord[] {
    return this.records;
  }

  async add(record: CommandExecutionRecord): Promise<void> {
    this.records.unshift(record);
    if (this.records.length > MAX_ENTRIES) {
      this.records.length = MAX_ENTRIES;
    }
    await this.persist();
    this.emitter.fire();
  }

  async clear(): Promise<void> {
    this.records = [];
    await this.persist();
    this.emitter.fire();
    this.logger.info('Command history cleared.');
  }

  /** Export the full history as JSON, for the "export to JSON/CSV" bonus feature to build on. */
  toJSON(): string {
    return JSON.stringify(this.records, null, 2);
  }

  /** Export the full history as CSV. */
  toCSV(): string {
    const header = 'Terminal,Command,Start Time,End Time,Duration (ms),Exit Code,Status';
    const rows = this.records.map((r) => {
      const duration = r.endTime !== undefined ? r.endTime - r.startTime : '';
      const escape = (value: string) => `"${value.replace(/"/g, '""')}"`;
      return [
        escape(r.terminal.name),
        escape(r.commandLine),
        new Date(r.startTime).toISOString(),
        r.endTime !== undefined ? new Date(r.endTime).toISOString() : '',
        duration,
        r.exitCode ?? '',
        r.status,
      ].join(',');
    });
    return [header, ...rows].join('\n');
  }

  private async persist(): Promise<void> {
    try {
      await this.context.globalState.update(STORAGE_KEY, this.records);
    } catch (err) {
      this.logger.error('Failed to persist command history.', err);
    }
  }

  dispose(): void {
    this.emitter.dispose();
  }
}
