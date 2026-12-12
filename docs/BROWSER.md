# Browser companion
**A Pomodoro browser extension for focused work, deliberate breaks, and a clear daily record.**

**[Install pomo →](BROWSER_INSTALL.md)** · No account or hosted service required. Load the unpacked Chrome extension from a local build.

![Adding a task, starting a focus session, pausing, checking settings, and resuming pomo in dark mode.](screenshots/demo.gif)

<details>
  <summary>Workspace in light and dark mode</summary>

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="screenshots/focus-dark.png">
  <img src="screenshots/focus-light.png" alt="pomo's focus workspace with a circular timer, task list, and daily progress.">
</picture>

</details>

## The problem

Starting a focused work session should take less effort than organizing the work itself. A timer buried in a tab is easy to lose, while another account or elaborate task system adds setup to a small daily habit.

pomo puts a timer in the browser toolbar and leaves planning, preferences, and progress in a larger workspace. **The goal is to make starting, pausing, and returning to one task feel straightforward.**

## How it works

1. **Choose an intention.** Add a task in the workspace or start without one.
2. **Start focusing.** The default session lasts 25 minutes. The popup, workspace, and toolbar badge share one timer.
3. **Take a break.** A completed focus session leads to a 5-minute break, with a 15-minute break after every fourth session. Automatic starts are optional.
4. **See your rhythm.** Review today's progress, the last seven days, and completed sessions in Activity.
5. **Make it yours.** Adjust durations, set a daily goal, choose an appearance, or export your local data.

<img src="screenshots/popup.png" alt="pomo's compact toolbar popup with timer controls, task selection, and today's session count." width="380">

Space starts or pauses, Shift + R resets, and ? opens shortcut help. Shortcuts stay out of the way while typing.

## Product decisions

| Decision | Trade-off |
| --- | --- |
| A toolbar popup and a full workspace | Two layouts to maintain; quick timer control stays close while tasks and history have room. |
| Local storage with no account | No cross-device sync or server backup; setup is immediate and personal work stays in the browser. |
| Count completed focus intervals | Interrupted sessions do not contribute partial minutes; progress reflects a clear, consistent unit. |
| Wait before starting the next interval | Returning takes one click; breaks and focus do not begin unexpectedly. Automatic starts are available. |
| Request notifications only when enabled | A user must opt in; the extension needs no page access or browsing-history permission. |
| Keep the task list small | No projects, deadlines, or collaboration; the task list supports the next session. |

## Architecture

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

Everything runs in the browser. A Manifest V3 service worker owns extension state; the React views receive saved updates. A separate localStorage adapter supports the development preview. [Read the architecture](BROWSER_ARCHITECTURE.md).

## Hard problems

**Time keeps passing when the interface closes.** The [timer model](../src/lib/model.ts) saves an absolute deadline. A test advances time by 17 minutes and 401 milliseconds without any rendering ticks and verifies the exact remainder. The extension reconstructs missing browser alarms from that deadline.

**Two views can finish the same session.** The [worker](../src/background.ts) queues reads, actions, and alarm events through one writer, saving completion before feedback. Tests send concurrent completion reads and assert that only one record survives; separate writes verify that every new task is retained.

**Sleep must not manufacture progress.** A late wake reconciles one interval, preserves its original completion time, and starts any automatic next interval from the current time. A simulated 24-hour gap still produces exactly one completed session. Pauses and duration edits preserve the active interval's original focus duration.

**Finishing a task must not transfer its time to the next task.** The initial model looked up the selected task at timer completion, which could credit an automatically selected successor. A session task snapshot now survives task completion and deletion. Tests also verify that an intentional task change still updates the active session.

## Results

- **42 unit tests pass**, covering timer deadlines, pause/resume, long-break cadence, storage recovery, task attribution, retention limits, and local-day statistics.
- **20 browser tests pass**: 13 preview tests and 7 installed-extension tests. They check reload persistence, keyboard behavior, exports, long tasks and dense history, responsive layouts, real alarms with every interface closed, worker recovery, concurrent writes, and invalid messages.
- **Zero axe WCAG A/AA violations** were detected across Focus, Activity, and Settings in both light and dark appearances. Automated accessibility checks do not replace assistive-technology testing.

These checks verify behavior in controlled scenarios. Productivity improvements, user retention, and notification delivery across operating systems have not been measured.

## How it was built

1. **Defined the timer rules.** A pure reducer separated focus cycles, tasks, and history from browser APIs.
2. **Added persistent execution.** The service worker paired saved deadlines with alarms, a serialized action queue, and optional notifications.
3. **Built both views.** The workspace and popup share the same model, with locally bundled typography, light/dark appearances, and keyboard controls.
4. **Exercised the edges.** Tests caught and fixed task attribution after automatic selection. Unit and isolated-browser checks cover sleep recovery, concurrent actions, storage validation, and interface accessibility.

## Tech stack

| Layer | Technology |
| --- | --- |
| Interface | React, TypeScript, CSS, bundled Inter font, Lucide icons |
| Extension | Chrome Manifest V3, service worker, alarms, optional notifications |
| Persistence | chrome.storage.local; localStorage for the preview |
| Build | Vite, local ZIP packaging |
| Tests | Vitest, Playwright, axe-core |
| Hosting | None required |

## Run it locally

Use Node.js 22.12 or later. Packaging also uses the system `zip` command.

```bash
# Install dependencies
npm ci

# Open the browser preview
npm run dev

# Check types and timer behavior
npm run check

# Install the isolated test browser and run browser checks
npx playwright install chromium
npm run test:e2e

# Build the extension and create release/pomo-chrome.zip
npm run package
```

No environment variables or API keys are required. Load the generated `dist` folder at `chrome://extensions` with Developer mode enabled. [Full installation and update instructions](BROWSER_INSTALL.md).

## Project structure

```text
src/App.tsx           Workspace, popup, and interaction controls
src/styles.css       Themes, responsive layouts, and motion preferences
src/lib/model.ts     Timer rules, storage validation, and statistics
src/lib/store.ts     Extension bridge and browser preview storage
src/background.ts   Alarm recovery, serialized state, and notifications
src/lib/model.test.ts  Timer and state unit tests
public/manifest.json Extension permissions and entry points
tests/e2e.spec.ts    Preview and installed-extension browser tests
scripts/package.mjs Build archive creation
docs/               Installation, architecture, privacy, and screenshots
```

## What's next

- pomo is an unpacked Chrome extension, not a Chrome Web Store release. The build cannot be loaded into Safari.
- Browser alarms may arrive late after sleep. The preview needs an open tab to process transitions; desktop notifications require the extension.
- Data stays in the current browser. Exports are readable JSON archives; importing them is not implemented.
- The model retains up to 100 tasks and the latest 2,000 focus sessions. The activity list shows the most recent 30 records.

The next useful work is testing the installation and notification experience across operating systems, validating whether the daily progress view helps people return, and adding a reviewed data-import flow.

[Install](BROWSER_INSTALL.md) · [Architecture](BROWSER_ARCHITECTURE.md) · [Privacy](PRIVACY.md)
