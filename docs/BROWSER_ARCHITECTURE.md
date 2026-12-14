# Pomodoro architecture

Pomodoro ships one React interface as a full workspace and a compact extension popup. A pure TypeScript model owns the timer rules. The extension service worker saves timer state and handles transitions. A browser-only store supports the local development preview.

## Extension data flow

```mermaid
flowchart TD
  subgraph Views[Interface]
    direction LR
    P[Popup] ~~~ W[Workspace]
  end
  subgraph Engine[Timer engine]
    direction LR
    Q[Serialized actions] --> M[Pure model]
  end
  subgraph Device[Browser services]
    direction LR
    S[Local storage] ~~~ A[Alarms] ~~~ N[Optional notifications]
  end
  Views --> Engine
  Engine --> Device
```

The UI sends `POMO_GET_STATE` or `POMO_ACTION` messages. The worker returns the saved state, and `chrome.storage.onChanged` keeps other open Pomodoro views current. No server participates in this flow.

## Timer model

[src/lib/model.ts](../src/lib/model.ts) exports the state types, action reducer, storage normalizer, deadline reconciliation, and daily statistics helpers. The functions accept an explicit time so tests can advance time without waiting.

| Field | Purpose |
| --- | --- |
| `mode` | `focus`, `shortBreak`, or `longBreak`. |
| `status` | `idle`, `running`, or `paused`. |
| `endsAt` | Absolute deadline for a running interval. |
| `remainingMs` | Preserved duration when paused. |
| `totalMs` | Duration chosen for this interval, independent of later settings changes. |
| `startedAt` | Original start time retained across pauses. |
| `sessionTask` | Task snapshot for the active focus interval. |
| `cycleCount` | Completed focus intervals used for long-break cadence. |
| `tasks`, `sessions` | Local task list and completed focus records. |
| `settings` | Durations, cadence, daily goal, automatic starts, notifications, sound, and theme. |

The displayed countdown is `max(0, endsAt - now)`, bounded by the current interval duration. Rendering ticks only refresh the display; they do not subtract from the stored timer.

### Transitions

| Action or event | Result |
| --- | --- |
| Start | Set the deadline to now plus the remaining time. |
| Pause | Save the time left and remove the deadline. |
| Reset | Return the current mode to its configured duration. |
| Skip | Select the next mode without recording unfinished focus. |
| Choose another mode | Start that mode idle at its configured duration. |
| Focus deadline reached | Save one session, increment the cycle, and select a short or long break. |
| Break deadline reached | Return to focus without adding a focus record. |

Long breaks follow the configured number of completed focus sessions. Automatic starts are independent for breaks and focus. Reconciliation processes only one elapsed interval per call. If a computer wakes long after its deadline, the next automatic interval begins at wake time; no synthetic chain of completed sessions is created.

An interval keeps its `totalMs` and deadline when durations change during a running or paused session. An idle interval adopts new durations immediately. Completed records store the interval's focus duration, excluding paused time.

Task attribution captures a task snapshot when focus begins. An explicit task selection or rename updates that snapshot, while completing or deleting the task preserves it. Automatically selecting the next open task therefore does not transfer credit for the interval in progress. Completed records retain their copied titles, so later edits do not rewrite history. Daily progress groups sessions by the local calendar day of `completedAt`; the activity chart uses the current local timezone.

## Service worker

[src/background.ts](../src/background.ts) registers event listeners synchronously, then restores state when its worker lifetime begins. Messages, startup events, installation events, and alarms all enter one promise queue.

Each queued operation:

1. Reads `pomo-state` from `chrome.storage.local`.
2. Validates the stored data without consuming a completion event.
3. Reconciles an elapsed deadline and applies the requested action.
4. Saves the new state before issuing completion feedback.
5. Restores or clears alarms, refreshes the badge, and optionally sends a notification.

This gives popup and workspace actions one writer. Concurrent requests see the previous operation's saved result. A repeated completion read therefore sees the next interval rather than recording the same interval twice.

`pomo-deadline` is a one-shot alarm for `endsAt`. `pomo-badge` runs once per minute while a timer is running. Idle and paused timers clear both alarms. Missing alarms are reconstructed from saved state whenever the worker starts or processes an operation.

Chrome can delay alarms and does not wake a sleeping device for them. The deadline remains the source of truth. If all extension views are closed, the worker can still complete a session when Chrome delivers its alarm. A browser restart or delayed wake reconciles the elapsed interval when processing resumes.

Notifications require both the user's setting and Chrome's optional permission. Notification or badge failures do not undo an already saved session. The custom completion chime belongs to the visible UI; the worker only requests native notification sound according to the sound preference.

## Storage validation and bounds

The storage schema has `version: 1`. Unknown versions and invalid root data return to an initial empty state. Validation removes malformed or duplicate records, clamps settings, and resets a running timer that lacks a valid deadline.

The model retains up to 100 tasks and the latest 2,000 sessions. Task titles are trimmed, normalized, and limited to 120 characters. The activity screen displays the most recent 30 sessions, while statistics use retained history.

The state is stored locally rather than in Chrome Sync. Export creates a JSON file on the user's device. There is no import flow or server backup. See [PRIVACY.md](PRIVACY.md) for permissions and deletion behavior.

## Browser preview

[src/lib/store.ts](../src/lib/store.ts) detects whether the interface has an extension runtime. The preview uses the same model with `localStorage`, storage events, and Web Locks where available to serialize writes across tabs.

An open preview checks expired deadlines every second and when focus or visibility returns. It has no service worker timer or desktop notifications. Closing all preview tabs defers reconciliation until the preview opens again. Its data is separate from the extension's `chrome.storage.local` data.

## UI and build

[src/App.tsx](../src/App.tsx) renders Focus, Activity, Settings, and the compact popup. It refreshes the visible countdown, handles keyboard controls, exports data, requests optional notification permission, and plays the visible-view chime. [src/styles.css](../src/styles.css) provides light, dark, and system appearances, responsive layouts, keyboard focus states, and reduced-motion/transparency preferences.

Vite builds `index.html`, `popup.html`, and the background entry. The worker is emitted at `background.js` to match the manifest. All extension assets are bundled locally under a self-only script policy. The extension requests no host permissions and installs no content scripts.

`npm run package` builds the application and archives `dist` as `release/pomodoro-chrome.zip`. Build outputs are ignored by Git. No hosted service or deployment credentials are required.

## Verification

- [Model tests](../src/lib/model.test.ts) cover deadline accuracy, pauses, late wake, automatic starts, long-break cadence, settings changes, tasks, storage validation, retention bounds, and local-day statistics.
- [Browser tests](../tests/e2e.spec.ts) exercise the preview, keyboard behavior, persistence, exports, history confirmation, accessibility, responsive bounds, and network requests.
- The same browser suite loads the built extension in an isolated Chromium profile to test shared state, actual alarms with views closed, simultaneous writes, invalid messages, and service-worker restart recovery.

The extension tests use temporary profiles and headless Chromium. They do not attach to a person's existing browser session. Automated checks do not establish real-world productivity gains or guarantee operating-system notification delivery.
