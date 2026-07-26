/**
 * A pattern is treated as a regex when wrapped in slashes, e.g.
 * "/^docker compose up/". Optional trailing flags are supported:
 * "/^npm run dev$/i". Anything else is matched as an exact string
 * (after trimming whitespace from both sides).
 *
 * Deliberately has zero dependency on `vscode` so it can be unit
 * tested directly with plain mocha, without an extension host.
 */
function parseRegexPattern(pattern: string): RegExp | undefined {
  const match = /^\/(.+)\/([a-z]*)$/i.exec(pattern);
  if (!match) {
    return undefined;
  }
  const [, body, flags] = match;
  try {
    return new RegExp(body, flags);
  } catch {
    return undefined;
  }
}

/**
 * Checks a command line against the configured ignore list.
 * Invalid regex patterns are skipped rather than throwing, since a
 * bad user-authored pattern shouldn't crash command tracking.
 */
export function isCommandIgnored(
  commandLine: string,
  patterns: readonly string[],
  onDebug?: (message: string) => void,
): boolean {
  const trimmedCommand = commandLine.trim();

  for (const rawPattern of patterns) {
    const pattern = rawPattern.trim();
    if (pattern.length === 0) {
      continue;
    }

    const regex = parseRegexPattern(pattern);
    if (regex) {
      if (regex.test(trimmedCommand)) {
        return true;
      }
      continue;
    }

    if (trimmedCommand === pattern) {
      return true;
    }
  }

  onDebug?.(`Command "${trimmedCommand}" not in ignore list.`);
  return false;
}
