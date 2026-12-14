# Pomodoro

**A focus timer for writing, studying and coding, with mountain views, nature sounds and a log of time spent on each task.**

**[Try it → pomodoro.bhanusadhu.com](https://pomodoro.bhanusadhu.com)** · No account or installation needed.

![Pomodoro ready for 25 minutes of focus over the sunlit peaks of Mont Blanc.](docs/screenshots/pomodoro.jpg)

## The problem

You check off “Draft” with a minute left on the clock. “Send” moves to the top of your list and the timer rings. Which task gets those 25 minutes?

**The goal is to start work in one click and know where the time went without keeping a separate log.**

## How it works

1. **Press Start** or hit <kbd>Space</kbd> for 25 minutes of focus. Add a task before you start or while the clock runs.
2. **Set the scene.** Switch between Mont Blanc, Olympic Forest and the Pacific Coast. Pair any view with wind, rain or waves, or keep it quiet.
3. **Take a break.** The timer offers 5 minutes between sessions and 15 after every fourth session. Adjust the lengths and automatic starts in Settings.
4. **Open Activity** to see today’s goal, the last seven days of focus time and the tasks behind each session.

![Pomodoro in dark mode, starting a session, switching landscapes, pausing and resetting the timer.](docs/screenshots/demo.gif)

## Product decisions

| Decision | Cost and benefit |
| --- | --- |
| Start with an empty task list | You can begin immediately. Sessions without a task have a duration but no description. |
| Fade secondary controls | They’re harder to spot at rest. A tap, mouse movement or keypress brings them back. Pause stays visible. |
| Count only finished intervals | Resetting at minute 24 loses those minutes. Every entry in Activity represents a full session. |
| Start breaks manually by default | Each break takes an extra click, so a late start still gives you the full break. |
| Save work in this browser | Tasks stay on your device. Clearing site data removes the history, so Settings includes a JSON export. |

## Architecture

```mermaid
flowchart TD
  subgraph input["Web timer"]
    direction LR
    a["Start or pause"] ~~~ b["Deadline"] ~~~ c["Tab reopens"]
  end
  subgraph update["State update"]
    direction LR
    d["Read saved state"] --> e["Check elapsed time"] --> f["Apply action"]
  end
  subgraph result["Browser"]
    direction LR
    g["Save changes locally"] --> h["Refresh timer and Activity"]
  end
  input --> update --> result
```

Vercel serves static files. The browser runs the [timer model](src/lib/model.ts), stores sessions in `localStorage` and synthesizes stereo [soundscapes](src/lib/soundscapes.ts) with Web Audio.

When several tabs are open, the [store](src/lib/store.ts) uses Web Locks where available to take turns updating the saved timer. A storage event tells the other tabs to read the latest state.

## Hard problems

**Giving the right task credit.** The first version looked up the selected task when the timer rang. Replaying the opening example credited “Send” with **25 minutes**. The [model](src/lib/model.ts) now saves the task when you start. The same replay gives “Draft” all **25 minutes**, even after the list advances. You can still switch tasks explicitly.

**Ending a session between ticks.** The [store](src/lib/store.ts) once checked for completion every second. In a simulation starting **250 ms** after polling began, the break began **750 ms** late. Scheduling one callback for the deadline removed that delay in the simulation. Suspended tabs can still wake late, so the [clock](src/useTimer.ts) refreshes on return.

**Recovering after sleep.** Automatic starts could fill a day’s history while a laptop sleeps. The [recovery test](src/lib/model.test.ts) jumps ahead **24 hours**. The timer records **1** session at its original deadline and starts a fresh break on wake.

## Results

| Check | What happened |
| --- | --- |
| Live site with a simulated clock | **4** focus sessions, **3** short breaks and **1** long break produced **100 minutes** of focus. All four entries survived a reload. |
| [Timer tests](src/lib/model.test.ts) | **42** Vitest tests passed, including changes to a running timer, malformed storage and sessions crossing midnight. |
| [Website tests](tests/website.spec.ts) | **13** Playwright tests passed. They cover link previews, changes across tabs, keyboard controls and phone layouts down to **320 pixels** wide. |
| Automated accessibility | axe found **0** violations across the timer and the Settings, Tasks, Activity and Soundscapes panels in the tested states. |

![Activity in dark mode showing the daily goal, chart of the last seven days and a completed focus session.](docs/screenshots/activity.jpg)

These tests don’t measure whether the scenery helps people concentrate or return for another session.

## How it was built

1. **Timer rules.** A TypeScript model separated the clock from the interface so tests could simulate a whole day in one step.
2. **Task history.** Saving the task with each session fixed the draft example above.
3. **Scenery and sound.** The browser layers filtered noise and short impacts to create the sound of rain on leaves. It never needs to download an audio track.
4. **Focus view.** The landscape fills the screen behind the clock. Tasks and Activity open in panels.
5. **Phone layout.** Fixed arrow positions keep the scene controls steady as place names change.

## Tech stack

| Layer | Technology |
| --- | --- |
| Website | React, TypeScript, CSS, Web Audio |
| Storage across tabs | Web Locks where available, localStorage and storage events |
| Images | WebP landscapes, Sharp for icons and Playwright for the link preview |
| Testing | Vitest, Playwright, axe |
| Build and hosting | Vite, Vercel |

## Run it locally

Use Node.js 22.12 or newer and npm.

```bash
# Install the locked dependencies
npm ci

# Start the website, then open the local URL printed by Vite
npm run dev

# In a second terminal, check types and timer behavior
npm run check

# Test the website in Chromium
npx playwright install chromium
npm run test:e2e

# Rebuild the icons and link preview after changing the artwork
npm run art

# Build and preview the production website
npm run build
npm run preview
```

No API keys or environment variables are required. [Vercel](vercel.json) runs `npm run build` and publishes the static files in `dist/`.

## Project structure

```text
index.html                Page metadata, icons and link preview
public/scenes/            Landscape images
src/main.tsx              Timer, landscapes and keyboard controls
src/useTimer.ts           Display clock, chime and notifications
src/Progress.tsx          Tasks, daily goals and session history
src/Settings.tsx          Preferences and data export
src/lib/model.ts          Timer rules and daily totals
src/lib/store.ts          Saved state and updates across tabs
src/lib/soundscapes.ts    Stereo wind, rain and surf
tests/website.spec.ts     Browser tests
```

## What’s next

* **Restoring a workspace.** Pomodoro can export a workspace but can’t import it yet. A restore preview could flag duplicate sessions before merging them.
* **Background alerts.** The chime needs an open tab. Test how long notifications take when a phone or laptop wakes.
* **Accessibility.** Check how screen readers announce the switch from focus to a break.

[Privacy and local storage](docs/PRIVACY.md)
