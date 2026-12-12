# Install pomo

pomo is an unpacked Chrome extension. It has not been published to the Chrome Web Store. The included Manifest V3 build targets Chrome 120 or later; it cannot be loaded into Safari.

## Use the prepared build

If you have the project folder, use its `dist` directory. If you have `release/pomo-chrome.zip`, extract the archive into a permanent folder first. The folder you choose must contain `manifest.json` directly inside it.

1. Open `chrome://extensions` in Chrome.
2. Turn on **Developer mode** in the upper-right corner.
3. Select **Load unpacked** and choose `dist` or the extracted archive folder.
4. Open Chrome's extensions menu and pin **pomo** to the toolbar.
5. Select pomo's icon to start a session. Select **Your workspace** to manage tasks, see activity, and adjust settings.

Keep the unpacked folder in place. Chrome loads the extension from that folder.

## Build from source

Use Node.js 22.12 or later and npm. Creating the archive also requires the `zip` command, which is included with macOS and many Linux installations.

```bash
git clone https://github.com/bhnsadhu/pomodoro.git
cd pomodoro
npm ci
npm run check
npm run package
```

This creates:

| Output | Use |
| --- | --- |
| `dist/` | Load this folder directly into Chrome. |
| `release/pomo-chrome.zip` | Extract and load on another computer. |
| `release/INSTALL.md` | A copy of these instructions. |

If `zip` is unavailable, run `npm run build` and load `dist` directly. No environment variables, accounts, or API keys are required.

## Your first session

The default cycle is 25 minutes of focus, a 5-minute short break, and a 15-minute long break after every fourth completed focus session. Add and select a task in the workspace or start without one. A session remembers its task even if you finish or delete the task while the timer runs. Explicitly selecting another task updates the current session's attribution.

Pause preserves the remaining time. Reset starts the current mode over. Skip moves to the next mode. Resetting or skipping an unfinished focus session does not add it to your history. Switching modes starts that mode fresh.

Settings changes save automatically. New durations apply immediately to an idle timer and to the next session when a timer is running or paused. Automatic starts are off by default, so each break and focus session waits for you unless you enable them.

## Notifications and sound

In **Settings**, turn on desktop notifications to request Chrome's notification permission. Notifications are optional. Chrome and your operating system must also allow notifications for them to appear.

**Completion chime** plays while a pomo view is visible after you have interacted with its audio controls or started the timer. It does not keep an audio player running after all pomo views close. The same setting allows system notification sound where the operating system supports it.

The toolbar badge displays rounded-up minutes while running and a pause mark while paused. It refreshes periodically; open pomo for the precise countdown.

## When you close a view or your computer sleeps

The installed extension uses browser alarms, so closing the popup or workspace does not stop a running timer. Chrome may delay an alarm, especially while your computer sleeps. pomo uses the saved deadline to recover when Chrome runs again.

Recovery records the one focus session that elapsed. It does not fill the time away with extra sessions. If automatic starts are enabled, the next interval starts when pomo resumes processing.

## Preview without installing

```bash
npm run dev
```

Open the local address printed by Vite. The preview stores its own data in that browser origin and needs a tab open to process timer transitions. Reopening it reconciles the saved deadline. Desktop notifications require the installed extension.

Preview data and extension data are separate. Neither syncs to other browsers or devices.

## Update and keep your data

Build again with `npm run package`, then select pomo's **Reload** button at `chrome://extensions`. Keep using the same unpacked folder. You can export a JSON copy of your tasks, settings, and session history using **Export data** in Settings before updating.

The export is a readable archive; there is no import screen yet. Removing the extension or clearing its data can erase your local history. pomo retains up to 100 tasks and the latest 2,000 completed focus sessions.

## Keyboard controls

| Key | Action |
| --- | --- |
| Space | Start, pause, or resume in Focus. |
| Shift + R | Reset the current session in Focus. |
| ? | Show shortcut help in Focus. |
| Escape | Close an open dialog. |

Timer shortcuts do not run while you are typing or using an input control.

[Privacy](PRIVACY.md) · [Architecture](ARCHITECTURE.md) · [Source](https://github.com/bhnsadhu/pomodoro)
