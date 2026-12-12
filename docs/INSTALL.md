# Install pomo for macOS

pomo runs in the macOS menu bar. The native app requires macOS 13 or later. The prepared build from this workspace targets Apple silicon; the build script produces the architecture of the Mac running it.

## Use the prepared app

[Download the Apple silicon build](https://github.com/bhnsadhu/pomodoro/releases/latest/download/pomo-macos.zip).

1. If using `release/pomo-macos.zip`, extract it to reveal `pomo.app`.
2. Move `pomo.app` into your user Applications folder, `~/Applications`, or the system Applications folder.
3. Open the app when you are ready. Its timer icon appears on the right side of the menu bar; it does not add a Dock icon.
4. Click the menu bar icon to choose a session and start the timer.

The build script creates the app and archive. It does not open the app, install a login item, or request notification permission.

The local build has an ad-hoc code signature. It has not been signed with a Developer ID or notarized for public distribution. A downloaded copy may require a manual decision in macOS Privacy & Security; see [Apple's guidance for opening downloaded apps](https://support.apple.com/en-us/102445). The build does not disable Gatekeeper or change security settings.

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

The results are `release/pomo.app` and `release/pomo-macos.zip`. The script renders the app icon, writes the menu bar app's bundle metadata, verifies its code signature, and creates the archive. No environment variables or API keys are required.

To install the app for your own macOS user without opening it:

```bash
mkdir -p "$HOME/Applications"
ditto release/pomo.app "$HOME/Applications/pomo.app"
```

## Your first session

The defaults are 25 minutes of focus, a 5-minute short break, and a 15-minute long break after four completed focus sessions. Press Start focus to begin immediately. Tasks and Activity are available from the more menu; adding a task is optional. Pause preserves the remaining time; Reset restarts the current mode; Skip moves on without recording unfinished work.

The countdown can appear beside the menu bar icon while a timer is running or paused. Closing the panel leaves the app and timer running. Right-click the menu bar icon for quick timer actions and Quit.

The icon starts toward the right so it stays clear of a MacBook's notch. Hold Command and drag it to choose another position; pomo remembers your placement. Opening pomo again from Applications reveals the timer panel instead of adding another icon.

Durations, daily goal, long-break cadence, automatic starts, appearance, sound, and countdown visibility are configurable. Duration changes apply immediately to an idle timer and to the next interval if one is already running or paused.

## Notifications and launch at login

Notifications and automatic starts are off initially. Enable notifications in pomo's settings to request macOS permission. System notification settings still control whether alerts appear.

Launch at login changes only when you choose that setting. It uses macOS's login-item service; pomo does not silently add itself during installation. Keep the app in Applications before enabling it.

## Sleep, quitting, and stored data

pomo saves an absolute deadline. After sleep or a later launch, it reconciles the interval that elapsed, then waits for you or starts the next interval according to your preferences. It does not award extra sessions for the time your computer was away.

Your native workspace is stored in your macOS user preferences under the `com.bhanusadhu.pomo` app domain. Export creates a JSON copy at a location you choose. There is no import screen or cloud backup.

Removing the app does not automatically remove its saved preferences. Clear history from pomo to remove completed sessions, or remove the app's preference data separately if you intend to erase the whole native workspace.

## Browser companion

A separate Chrome extension and browser workspace are also included. They do not sync with the macOS app. Follow the [browser installation guide](BROWSER_INSTALL.md) for that version.

[Privacy](PRIVACY.md) · [Architecture](ARCHITECTURE.md) · [Source](https://github.com/bhnsadhu/pomodoro)
