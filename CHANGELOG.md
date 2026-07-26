# Changelog

All notable changes to the "Shelltify" extension are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [0.1.0] - Unreleased

### Added

- Initial Shelltify release with VS Code terminal command lifecycle tracking via Shell Integration.
- Success, failure, and cancelled notifications with independent toggles, duration, terminal name, and exit code details.
- Native OS notifications that can use a full-image asset per notification kind.
- Persistent history, status-bar running-command indicator, master enable/disable toggle, and test commands for previewing notifications.
- Automatic Shell Integration detection warnings and a full settings surface.

### Changed

- Rebranded the extension from Terminal Notify to Shelltify across the manifest, output channel, commands, and docs.
- Updated packaging and publishing guidance to support local VSIX builds and Marketplace publishing with GitHub Actions.

### Fixed

- **Shell Integration detection is now per-terminal, not global.** Previously, one terminal (e.g. PowerShell) successfully establishing Shell Integration silently satisfied the check for *all* terminals — so a cmd.exe terminal opened afterwards, which VS Code has much weaker Shell Integration support for, was never flagged as unmonitored. Every terminal is now watched independently, with its own grace period and its own warning (logged always; the onboarding popup still only nags once).
- **Windows Ctrl+C is no longer misclassified as a failure.** Windows console apps interrupted by Ctrl+C exit with `STATUS_CONTROL_C_EXIT` (3221225786 / -1073741510), not POSIX's 130 — PowerShell and cmd.exe now correctly classify this as "cancelled" instead of "failed".
- **The default Windows notification sound was pointing at a file that doesn't exist** on modern Windows (`Windows Notify.wav`), so `enableSound` silently did nothing. It now uses `[System.Media.SystemSounds]::Asterisk`, which has no file dependency and always exists.
- **Native notification failures and channel-disabled states are now both logged explicitly**, so "the setting is off" is distinguishable from "it tried and failed" in the output channel.
- Removed a custom `appID` passed to the native Windows toaster — an unregistered Application User Model ID is a common cause of toasts silently not appearing; reverted to `node-notifier`'s default, better-tested identity.
- Failures and cancellations no longer respect the minimum-duration filter (only successful commands do).
- Commands with an undetermined exit code (e.g. Docker BuildKit's progress UI can prevent Shell Integration from reading one) now notify as "finished (exit code unknown)" instead of being silently dropped.
- Sound, native OS notifications, and the in-editor popup are now fully independent channels — disabling one no longer silences the others.
- Skip reasons are now logged at info level so they're visible in the output channel without enabling debug logging.

### Added

- Initial release.
- Command lifecycle tracking via VS Code's Shell Integration API (`onDidStartTerminalShellExecution` / `onDidEndTerminalShellExecution`) — no output parsing, no polling.
- Success (✔), failure (❌), and cancelled (⚠) notifications, each independently toggleable, with duration, terminal name, and exit code.
- Minimum-duration filter and an ignore list supporting exact-match and `/regex/flags` patterns.
- Sound on notification (system default or a custom sound file) for macOS, Windows, and Linux.
- Native OS notifications (via `node-notifier`) when the VS Code window is unfocused or minimized.
- Notification actions: Open Terminal, Copy Command, Dismiss.
- Per-terminal independent tracking, safe for any number of simultaneous terminals/commands.
- Persistent command history (Command Palette: **Shelltify: View History** / **Clear History**), capped at 200 entries.
- Status bar "Running commands: N" indicator, visible only while something is running.
- Master on/off toggle (**Shelltify: Toggle Notifications**) independent of the per-category settings.
- Test commands for previewing success/failure notifications on demand.
- Automatic detection of missing Shell Integration, with a one-time warning and a link to VS Code's docs.
- Full settings surface (12 settings) — see README.

[0.1.0]: https://github.com/karthikeya-theDev/shelltify/releases/tag/v0.1.0
