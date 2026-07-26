# Shelltify

Get notified the moment a terminal command finishes, fails, or is cancelled — no matter what it is. Docker builds, `npm install`, `cargo build`, `pytest`, a WSL script, a PowerShell job — Shelltify doesn't care what you ran, only when it stops running.

It works by reading VS Code's own [Shell Integration](https://code.visualstudio.com/docs/terminal/shell-integration) events, not by scraping terminal output. That means it's accurate for literally any command in any shell, and it costs nothing while your command is running — there's no polling, no scanning, no background timer.

## Features

- **Success / failure / cancelled notifications** — ✔ / ❌ / ⚠ popups with the command, duration, terminal name, and exit code (each individually toggleable).
- **Long-running commands are left alone.** `npm run dev`, `docker compose up`, `tail -f` — anything that's still running never fires a notification, because there's no "end" event until it actually ends.
- **Minimum duration filter.** Skip notifications for anything that finishes in under N seconds (default 3) — no point being told `ls` finished.
- **Ignore list.** Exact-match or `/regex/` patterns for commands you never want to hear about.
- **Sound** on success/failure/cancelled — system default or your own sound file.
- **Native OS notifications** (Windows/macOS/Linux) when the VS Code window itself is unfocused or minimized, so you don't miss it while you're in another app.
- **Multiple terminals, independently.** Two, ten, twenty terminals — each is tracked separately, and simultaneous commands never get crossed.
- **History.** Every finished command is logged (terminal, command, start/end time, duration, exit code, status) and browsable from the Command Palette.
- **Status bar.** An optional "Running commands: N" indicator, only shown while something's actually running.
- **Notification actions.** Open Terminal, Copy Command, or Dismiss — right from the popup.

## Requirements

Shell Integration must be enabled for your shell — Shelltify has nothing to detect without it. It's on by default in recent VS Code for the common shells (bash, zsh, fish, PowerShell, cmd). See [VS Code's Shell Integration docs](https://code.visualstudio.com/docs/terminal/shell-integration) if notifications aren't firing. Shelltify checks for this automatically on startup and will let you know if nothing's been detected.

## Installation

1. Open the Extensions view (`Ctrl+Shift+X` / `Cmd+Shift+X`).
2. Search for **Shelltify**.
3. Click **Install**.

Or, from a packaged `.vsix`:

```bash
code --install-extension shelltify-0.1.0.vsix
```

### Build and publish

```bash
npm install
npm run compile
npm run package:vsix
```

To publish to the VS Code Marketplace, set a `VSCE_PAT` secret in GitHub Actions and run the publish workflow.

## Usage

Just run commands in the integrated terminal as normal. Shelltify watches quietly in the background and pops up a notification once a command actually finishes.

Screenshots:

> _[Screenshot placeholder: success notification]_
>
> _[Screenshot placeholder: failure notification with exit code]_
>
> _[Screenshot placeholder: history quick pick]_
>
> _[Screenshot placeholder: status bar running-commands indicator]_

## Settings

| Setting | Default | Description |
|---|---|---|
| `terminalNotify.enableSuccessNotification` | `true` | Notify when a command exits 0. |
| `terminalNotify.enableFailureNotification` | `true` | Notify when a command exits non-zero. |
| `terminalNotify.enableCancelledNotification` | `true` | Notify when a command is cancelled (e.g. Ctrl+C). |
| `terminalNotify.minimumDuration` | `3` | Minimum duration, in seconds, before a **successful** command notifies. Failures, cancellations, and undetermined-exit-code results always notify, regardless of duration. |
| `terminalNotify.enableSound` | `false` | Play a sound alongside notifications. |
| `terminalNotify.soundType` | `"system"` | `"system"` or `"custom"`. |
| `terminalNotify.customSound` | `""` | Path to a sound file, used when `soundType` is `"custom"`. |
| `terminalNotify.ignoreCommands` | `[]` | Commands to never notify for — exact strings or `/regex/flags`. |
| `terminalNotify.showDuration` | `true` | Include duration in the notification text. |
| `terminalNotify.showTerminalName` | `true` | Include the terminal's name in the notification text. |
| `terminalNotify.showExitCode` | `true` | Include the exit code in failure notifications. |
| `terminalNotify.nativeNotifications` | `false` | Also raise a native OS notification when VS Code is unfocused/minimized. |

Example ignore list:

```json
"terminalNotify.ignoreCommands": [
  "npm run dev",
  "tail -f",
  "docker compose up",
  "/^python .*\\.py$/"
]
```

## Commands

Open the Command Palette (`Ctrl+Shift+P` / `Cmd+Shift+P`) and search for:

- **Shelltify: Toggle Notifications**
- **Shelltify: View History**
- **Shelltify: Clear History**
- **Shelltify: Test Success Notification**
- **Shelltify: Test Failure Notification**
- **Shelltify: Open Settings**

## FAQ

**Nothing's notifying me — what's wrong?**
Almost always Shell Integration. Open a fresh integrated terminal and check the "Shelltify" output channel (`View → Output`, then pick it from the dropdown) — it logs whether integration was detected.

**Why didn't `npm run dev` notify me?**
It's still running — that's by design. Long-running/dev-server-style commands only notify once they actually exit.

**Can I use a regex in the ignore list?**
Yes — wrap it in slashes: `"/^docker compose (up|logs)/"`. Optional flags go after the trailing slash, e.g. `/pattern/i`.

**Does this work over SSH / in a devcontainer / in WSL?**
Yes, as long as Shell Integration is active in that remote/container shell — it's a VS Code terminal feature, not tied to where the shell process actually runs.

## Known Limitations

- **cmd.exe has weak Shell Integration support in VS Code.** Shelltify will warn you (once, plus every time in the output channel) if a cmd.exe terminal never establishes it. PowerShell, bash, zsh, and WSL are all reliable; cmd.exe is not. Switch the terminal's shell if you need notifications there.
- Shell Integration occasionally can't determine an exit code for commands that draw their own terminal UI (Docker BuildKit's progress output is a common case). These are shown as a distinct "finished (exit code unknown)" notification rather than being dropped — check the output channel for a warning explaining why.
- "Native OS notification" support depends on the underlying OS notification helper being available in your environment; it degrades silently (no popup, no crash) if it isn't — see Troubleshooting below.
- There's no single VS Code API for "shell type" — the terminal name is always accurate, but the reported shell type is best-effort.

## Troubleshooting

Open **View → Output**, then pick **Shelltify** from the channel dropdown — every notify/skip decision is logged there with a reason.

**Native (OS-level) notifications aren't appearing on Windows.**
The in-editor popup still works even if this fails — native notifications are a separate channel via `node-notifier`'s Windows toast helper (SnoreToast). Check the output channel: a failed attempt logs the underlying error. Common causes:
- Windows **Focus Assist** is on and suppressing toasts.
- Notifications are disabled for the helper app under **Settings → System → Notifications**.
- The helper binary got flagged/blocked by antivirus software.

Native notifications also only fire while the VS Code window is unfocused (by design — that's the point of them); the output channel logs when one is skipped for being focused, so you can tell the difference between "skipped because focused" and "attempted but failed."

**A command finished but I never got notified.**
Check the output channel for a line starting with "Notification skipped for..." — it names the exact reason (ignore list, notifications toggled off, etc.). If instead you see "Could not determine an exit code," that's the Shell Integration limitation above — you should still get a "❔ finished (exit code unknown)" notification for it; if you don't see even that, check whether `terminalNotify.toggleNotifications` was switched off.

## Roadmap

- Export history to JSON/CSV from the Command Palette
- Search/filter within the history view
- Activity Bar badge for the running-command count
- Optional integration with VS Code Tasks

## Contributing

Issues and PRs welcome. Before submitting a PR:

```bash
npm install
npm run lint
npm run test:unit
npm run test:integration
```

## Packaging & Publishing

Package a `.vsix` you can install locally or hand to someone else:

```bash
npm install
npm run compile
npx vsce package
```

This produces `shelltify-<version>.vsix` in the project root — install it with
`code --install-extension shelltify-<version>.vsix`.

To publish to the VS Code Marketplace:

1. Create a [publisher](https://marketplace.visualstudio.com/manage) and replace
   `your-publisher-id` in `package.json` (the `publisher` field, and the `repository`/`bugs`/`homepage` URLs)
   with your real publisher id.
2. Get a Personal Access Token from Azure DevOps with **Marketplace: Manage** scope.
3. Log in and publish:

```bash
npx vsce login <publisher-id>
npx vsce publish
```

`vsce publish` runs `vscode:prepublish` (which compiles) automatically, so a plain
`npx vsce publish patch|minor|major` will also bump the version in `package.json` for you.

Before your first real publish, swap out the assets in `resources/` with your final 128×128 branding if you want a more polished Marketplace appearance.

## License

[MIT](./LICENSE)
