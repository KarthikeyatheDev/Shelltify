export enum ExecutionStatus {
  Running = 'running',
  Success = 'success',
  Failure = 'failure',
  Cancelled = 'cancelled',
  Unknown = 'unknown',
}

export const SIGINT_EXIT_CODE = 130;

/**
 * Windows console apps interrupted by Ctrl+C do NOT use 130 — they
 * exit with STATUS_CONTROL_C_EXIT (0xC000013A). Some shell-integration
 * implementations additionally truncate exit codes to a single byte
 * (0-255), matching the POSIX `$?` convention — in that case only the
 * low byte of 0xC000013A survives, i.e. 0x3A = 58.
 */
export const WINDOWS_CTRL_C_EXIT_CODES: readonly number[] = [
  3221225786, // 0xC000013A unsigned
  -1073741510, // 0xC000013A as a signed 32-bit integer
  58, // 0x3A — low byte of 0xC000013A, if truncated to one byte
];

export interface TerminalIdentity {
  readonly id: string;
  readonly name: string;
  readonly shellType: string | undefined;
}

export interface CommandExecutionRecord {
  readonly id: string;
  readonly terminal: TerminalIdentity;
  readonly commandLine: string;
  readonly startTime: number;
  endTime: number | undefined;
  exitCode: number | undefined;
  status: ExecutionStatus;
}