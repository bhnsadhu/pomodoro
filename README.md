# pomo

**A Pomodoro timer in your Mac menu bar, with tasks and local session history.**

**[Download for macOS →](https://github.com/bhnsadhu/pomodoro/releases/download/v1.0.0/pomo-macos.zip)** · Apple silicon · macOS 13 or later

[Installation and source build](docs/INSTALL.md)

<p align="center">
  <img src="docs/screenshots/native-dark.png" width="360" alt="pomo's native macOS panel in dark mode, with focus and break controls, a circular timer, task selection, and today's progress">
</p>

The native panel is rendered from the app's SwiftUI view. A separate [browser companion](docs/BROWSER.md) is included for Chrome.

## The problem

Focus sessions often span multiple apps. The countdown needs to stay within reach while the work stays in front. Opening a large dashboard just to pause a timer adds another interruption.

pomo places the countdown and its controls in the macOS menu bar. Tasks, breaks, and a local record of completed sessions support the same small loop.

**The goal: start a session, return to your work, and check progress without changing apps.**

## How it works

1. **Open the menu bar panel.** Choose focus, a short break, or a long break.
2. **Choose a task.** Add something to work on, select an existing task, or start an open session.
3. **Start focusing.** Close the panel and keep working. The menu bar can show the time remaining.
4. **Take the next break.** Completed focus sessions count toward your daily goal and long-break cycle.
5. **Adjust your rhythm.** Change durations, appearance, sound, notification preferences, or launch at login.

The initial rhythm is **25 / 5 / 15 minutes**, with a long break after **4** completed focus sessions. Automatic starts and notifications are off until enabled.

## Product decisions

| Decision | Trade-off |
| --- | --- |
| Native menu bar app with a compact panel | Keeps controls near the work; there is no Dock window to discover. A right-click menu provides quick actions and Quit. |
| Local storage with no accounts | Removes setup and server costs; history does not sync across Macs or the browser companion. |
| Absolute timer deadlines | Recovers elapsed time after sleep or relaunch; a computer cannot deliver a timely alert while it is asleep. |
| Completion-based progress | Only finished focus intervals count; resetting or skipping unfinished work does not increase totals. |
| Optional notifications and login startup | Leaves system behavior under the user's control; both features require an explicit setting change. |

## Architecture

```mermaid
flowchart TD
  subgraph Interface[Native interface]
    direction LR
    M[Menu bar item] ~~~ P[SwiftUI panel]
  end
  subgraph Logic[Local state]
    direction LR
    S[Main actor store] --> E[Focus engine]
  end
  subgraph System[macOS services]
    direction LR
    D[User preferences] ~~~ N[Local notifications] ~~~ L[Login item]
  end
  Interface --> Logic
  Logic --> System
```

The app runs entirely on the Mac. Foundation owns the timer rules; AppKit supplies the menu bar item and popover; SwiftUI renders the panel. [Architecture details](docs/ARCHITECTURE.md) describe persistence, wake recovery, and the independent browser implementation.

## Hard problems

**Keeping time when the interface stops updating.** The engine stores an absolute deadline and derives the display from it. Pausing stores the remainder; resuming creates a new deadline. A late wake completes one elapsed interval and starts the next from wake time, avoiding an invented chain of sessions. See [FocusEngine.swift](native/Sources/PomoCore/FocusEngine.swift).

**Keeping session attribution stable.** Starting a focus interval captures its task title. Completing or deleting that task can select another task for later work without changing which task receives the current interval. Explicit selection can change that attribution. The engine retains the copied title with the completed session.

**Recovering useful local data.** Stored data is decoded and normalized before use. Preferences are bounded, malformed records are discarded, duplicate IDs are removed, and missing or unusable deadlines return to a valid state. Task titles are trimmed at grapheme boundaries, preserving composed emoji and accented text.

**Packaging an actual menu bar application.** SwiftPM produces the executable; the [macOS build script](scripts/build-mac.sh) adds the app bundle, icon sizes, menu bar metadata, and local code signature. The archive contains a `.app` that can live in the user's Applications folder.

## Results

The **27 native engine tests** cover deadlines, pause/resume, late wake, long-break cadence, task attribution, preference changes, corrupted storage, Unicode titles, and retention limits. The macOS bundle is built in release mode and checked with `plutil` and `codesign`.

The browser companion has **42 model tests** and **20 browser tests**, including real extension alarms, service-worker restarts, simultaneous writes, and persistence after closing the popup. Its automated accessibility scans report **0 WCAG A/AA violations** across Focus, Activity, and Settings in both themes.

Browser stress tests exercise **100 tasks**, **2,000 sessions**, **120-minute timers**, long multilingual titles, and layouts down to **320px**, plus the viewport equivalent of **200% zoom**. A clipped narrow-screen layout was found and fixed by removing the grid's implicit minimum width.

The native panel is rendered offscreen for visual inspection. Operating-system notification delivery, login-item prompts, and long-term productivity outcomes are not established by those checks.

## How it was built

1. **Timer rules.** Separate clock calculations from rendering, with explicit state transitions and deterministic tests.
2. **Browser companion.** Add a local workspace, extension popup, serialized worker, and recovery checks.
3. **Interface refinement.** Use restrained surfaces, readable type, keyboard feedback, and light and dark appearances.
4. **Native application.** Build a Foundation engine and a SwiftUI panel hosted from the macOS menu bar.
5. **Packaging and verification.** Assemble the native bundle, render the real panel without opening a window, and package both distribution formats.

## Tech stack

| Layer | Technology |
| --- | --- |
| Native interface | SwiftUI, AppKit, SF Symbols |
| Native state | Swift 6, Foundation, Codable, UserDefaults |
| macOS integration | UserNotifications, ServiceManagement |
| Native build and tests | Swift Package Manager, Swift Testing, codesign |
| Browser companion | React, TypeScript, Vite, Manifest V3 |
| Browser verification | Vitest, Playwright, axe-core |
| Services | None; no database or hosted runtime |

## Run it locally

```bash
# Install the icon renderer and browser development dependencies.
npm ci

# Check the native timer engine.
swift test --package-path native

# Create release/pomo.app and release/pomo-macos.zip without launching.
./scripts/build-mac.sh

# Verify the browser companion.
npm run check
npm run test:e2e

# Build the optional Chrome extension archive.
npm run package
```

No environment variables or API keys are needed. The native script builds for the current Mac's architecture and applies an ad-hoc signature. It does not register a login item or change system security settings.

## Project structure

```text
native/                     Swift package for the macOS app
  Sources/PomoCore/          Timer engine and serializable state
  Sources/PomoApp/           Menu bar, panel, and system integrations
  Tests/PomoCoreTests/       Deterministic native engine tests
scripts/build-mac.sh         Native bundle and archive builder
src/                        Browser workspace and extension runtime
tests/                      Browser and installed-extension checks
public/                     Extension manifest and shared icon
release/                    Generated apps and archives, ignored by Git
docs/                       Installation, architecture, privacy, screenshots
```

## What's next

- The local macOS build is ad-hoc signed, without Developer ID signing or notarization.
- Native, extension, and preview workspaces remain separate; there is no sync or import flow.
- Retention is bounded to **100 tasks** and **2,000 completed sessions** per workspace.
- Verify notification and login behavior across supported macOS versions, then gather real-use feedback on the focus loop.

[Install](docs/INSTALL.md) · [Architecture](docs/ARCHITECTURE.md) · [Privacy](docs/PRIVACY.md) · [Browser companion](docs/BROWSER.md)
