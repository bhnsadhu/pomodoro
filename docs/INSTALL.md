# Install Pomodoro for macOS

Pomodoro runs in the menu bar on macOS 13 or later. You can also [start a timer in your browser](https://pomodoro.bhanusadhu.com/) without installing anything.

## Use the prepared app

Open a successful [Check and package run](https://github.com/bhnsadhu/pomodoro/actions/workflows/check.yml) and download its macOS artifact. If an artifact has expired or you need a build for your Mac’s architecture, [build from source](#build-from-source).

1. Extract the downloaded artifact, then unzip `pomodoro-macos.zip` to reveal `Pomodoro.app`.
2. Move `Pomodoro.app` into your user Applications folder, `~/Applications`, or the system Applications folder.
3. Quit any running copy of the earlier app before opening Pomodoro. Its timer icon appears on the right side of the menu bar.
4. Click the menu bar icon to choose a session and start the timer.

The build script creates the app and archive. It does not open the app, install a login item, or request notification permission.

The build uses an ad-hoc signature. It lacks Developer ID signing and notarization. If macOS asks you to review a downloaded copy, see [Apple's guidance for opening downloaded apps](https://support.apple.com/en-us/102445).

## Build from source

Use macOS with Xcode command-line tools providing Swift 6 or later, plus Node.js 22.12 or later for the icon renderer. The native timer has no third-party Swift dependencies.

```bash
git clone https://github.com/bhnsadhu/pomodoro.git
cd pomodoro

# Install the local SVG icon renderer.
npm ci

# Verify the native timer model.
swift test --package-path native

# Build, bundle, sign locally, and archive the app.
./scripts/build-mac.sh
```

The results are `release/Pomodoro.app` and `release/pomodoro-macos.zip`. The script renders the app icon, writes the menu bar app's bundle metadata, verifies its code signature, and creates the archive. No environment variables or API keys are required.

These commands install the app for your own macOS user without opening it.

```bash
mkdir -p "$HOME/Applications"
ditto release/Pomodoro.app "$HOME/Applications/Pomodoro.app"
```

## Your first session

The defaults are 25 minutes of focus, a 5-minute short break, and a 15-minute long break after four completed focus sessions. Press **Start focus** to begin. The More menu holds Tasks and Activity. Pause preserves the remaining time. Reset restores the full duration. Skip moves on without recording unfinished work.

The countdown can appear beside the menu bar icon while a timer is running or paused. Closing the panel leaves the app and timer running. Right-click the menu bar icon for quick timer actions and Quit.

Hold Command and drag the icon to choose another position. Pomodoro remembers your placement. Opening Pomodoro again from Applications reveals the existing timer panel.

Durations, daily goal, long-break cadence, automatic starts, appearance, sound, and countdown visibility are configurable. Duration changes apply immediately to an idle timer and to the next interval if one is already running or paused.

## Notifications and launch at login

Notifications and automatic starts are off initially. Enable notifications in Pomodoro's settings to request macOS permission. System notification settings still control whether alerts appear.

To launch Pomodoro at login, move it to Applications and enable **Launch at login** in Settings.

## Sleep, quitting, and stored data

Pomodoro saves an absolute deadline. After sleep or a later launch, it reconciles the interval that elapsed, then waits for you or starts the next interval according to your preferences. It does not award extra sessions for the time your computer was away.

Pomodoro keeps the original `com.bhanusadhu.pomo` preference domain so upgrades retain your tasks, sessions, and settings. Export creates a JSON copy at a location you choose. There is no import screen or cloud backup.

Removing the app does not automatically remove its saved preferences. Clear history from Pomodoro to remove completed sessions, or remove the app's preference data separately if you intend to erase the whole native workspace.

## Browser companion

A separate Chrome extension and browser workspace are also included. They do not sync with the macOS app. Follow the [browser installation guide](BROWSER_INSTALL.md) for that version.

[Privacy](PRIVACY.md) · [Architecture](ARCHITECTURE.md) · [Source](https://github.com/bhnsadhu/pomodoro)
