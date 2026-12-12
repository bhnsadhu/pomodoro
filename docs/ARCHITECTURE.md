# pomo architecture

pomo's primary application is a native macOS menu bar utility. The repository also includes an independent Chrome extension and web workspace. They share product behavior, but have separate implementations and local storage.

## Native application

```mermaid
flowchart TD
  subgraph Interface[Interface]
    direction LR
    B[NSStatusItem] ~~~ P[SwiftUI panel]
  end
  subgraph State[State and rules]
    direction LR
    S[PomoStore] --> F[FocusState]
  end
  subgraph Platform[macOS services]
    direction LR
    D[UserDefaults] ~~~ N[Local notifications] ~~~ L[Login item]
  end
  Interface --> State
  State --> Platform
```

[Package.swift](../native/Package.swift) declares a macOS 13 executable, a Foundation-only `PomoCore` library, and its tests. There are no third-party Swift dependencies.

### Menu bar and panel

[PomoLauncher.swift](../native/Sources/PomoApp/PomoLauncher.swift) creates an AppKit `NSStatusItem` and hosts [PomoPanel](../native/Sources/PomoApp/PomoPanel.swift) in an `NSPopover`. The app runs as an accessory and its bundle sets `LSUIElement`, so it has no Dock icon.

The menu bar item uses a template SF Symbol and an optional monospaced countdown. Left-click opens the panel. Right-click exposes timer actions and Quit. The panel contains Focus, Tasks, Activity, and Settings. Closing the panel leaves the application running.

The `--render-preview` command renders the panel without registering a menu bar item or opening a normal application session. It uses a preview store that does not persist data, run a clock, register login items, or request notifications.

### Store and macOS integration

[PomoStore.swift](../native/Sources/PomoApp/PomoStore.swift) is isolated to the main actor. It publishes the current `FocusState`, display time, and user-facing messages.

The store restores a Codable workspace from UserDefaults key `pomo.native.workspace.v1`, in the app's `com.bhanusadhu.pomo` domain. It validates and reconciles that state before use. Each user action processes an elapsed interval first, applies the change, saves the result, and updates its scheduled local notification.

A one-second timer refreshes the countdown while the application is running. `NSWorkspace.didWakeNotification` triggers another reconciliation after sleep. Timer ticks refresh a deadline-based calculation; they do not subtract one second from stored time.

Notifications use `UNUserNotificationCenter` and require an explicit permission request from Settings. Completion sound uses `NSSound`. Launch at login uses `SMAppService.mainApp`; registration changes only through the user's setting. Export opens `NSSavePanel` and writes JSON to the selected location.

### Timer engine

[FocusEngine.swift](../native/Sources/PomoCore/FocusEngine.swift) contains value types and deterministic transitions. Tests provide explicit dates to exercise long waits without waiting in real time.

| State | Purpose |
| --- | --- |
| `mode`, `status` | Focus or break, and idle, running, or paused. |
| `endsAt` | Absolute deadline for a running interval. |
| `remaining`, `total` | Paused remainder and the interval's original duration, in seconds. |
| `startedAt` | Original start time, retained across pauses. |
| `activeTaskID`, `sessionTaskTitle` | Selected task and the title attributed to the current session. |
| `cycleCount` | Completed focus intervals used for long-break cadence. |
| `tasks`, `sessions`, `preferences` | Local workspace and settings. |

Starting sets a deadline. Pausing saves the remaining duration and removes the deadline. Reset restores the current mode's configured duration. Skip chooses the next mode without recording incomplete work.

Completion records one focus interval, increments the cycle, and chooses a short or long break. Break completion returns to focus without adding a focus record. Reconciliation consumes at most one elapsed interval. If automatic starts are enabled after a delayed wake, the next interval begins at processing time; missed time does not create extra completed sessions.

Changing duration settings preserves an interval already running or paused. Idle timers adopt the new duration immediately. A task title captured for an active session remains stable if the task is completed or deleted. Explicitly selecting another task changes the current attribution.

### Validation and retention

Preferences are normalized to supported ranges. Restoration filters malformed or duplicate records, rejects invalid dates and durations, and repairs incomplete running states. Unreadable or oversized stored data returns an empty workspace.

The native model accepts up to 100 tasks, 120 grapheme clusters per normalized task title, and the latest 2,000 completed sessions. History in the panel shows the latest 30 sessions. Daily totals use the user's current calendar.

The browser model also retains 100 tasks and 2,000 sessions. Its title limit is 120 UTF-16 code units, clipped only at grapheme boundaries. These schemas are separate; neither implementation imports the other's data.

## Build and distribution

[scripts/build-mac.sh](../scripts/build-mac.sh) builds the SwiftPM release executable, renders the shared SVG into macOS icon sizes, creates `pomo.app`, writes bundle metadata, and applies an ad-hoc signature. It verifies the plist and signature before creating `release/pomo-macos.zip`.

The script builds for the host Mac's architecture. The prepared workspace build is arm64. The script does not launch the app, register a login item, install a privileged helper, or change Gatekeeper settings. Developer ID signing and notarization are not configured.

## Browser companion

The React workspace, extension popup, TypeScript reducer, and Manifest V3 worker are documented in [Browser architecture](BROWSER_ARCHITECTURE.md). The extension serializes timer actions through its service worker and stores state in `chrome.storage.local`; the development preview uses its own origin's `localStorage`.

Native, extension, and preview workspaces do not sync. None needs an account, hosted service, or network request to run its timer.

## Verification

[Native model tests](../native/Tests/PomoCoreTests/FocusEngineTests.swift) exercise deadlines, pauses, automatic starts, cadence, attribution, invalid storage, retention, Unicode, and local-day statistics. They do not automate system permission dialogs or login-item registration.

[Browser tests](../tests/e2e.spec.ts) run against a production preview and a headless installed extension with a temporary Chromium profile. They cover persistence, keyboard controls, export, history confirmation, accessibility, layout extremes, actual alarms, concurrent writes, and service-worker restart recovery.

The native panel is inspected through an offscreen render. No test needs to attach to the user's active browser or take control of their screen.
