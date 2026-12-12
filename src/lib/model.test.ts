import { describe, expect, it } from 'vitest';
import {
  createInitialState, dateKey, DEFAULT_SETTINGS, durationMs, hydrateState,
  reconcile, reduce, remainingMs, statsForDay, weekStats,
  type AppState,
} from './model';

const MINUTE = 60_000;
const NOW = new Date(2026, 5, 10, 10).getTime();
const fresh = () => createInitialState(NOW);
const run = (state = fresh(), now = NOW) => reduce(state, { type: 'start' }, now);
const finish = (state: AppState) => reconcile(state, state.endsAt!);

describe('deadline timer', () => {
  it('starts with an honest empty history and the standard focus cycle', () => {
    expect(fresh()).toMatchObject({ mode: 'focus', status: 'idle', remainingMs: 25 * MINUTE, totalMs: 25 * MINUTE, tasks: [], sessions: [] });
    expect(durationMs('shortBreak', { ...DEFAULT_SETTINGS })).toBe(5 * MINUTE);
    expect(durationMs('longBreak', { ...DEFAULT_SETTINGS })).toBe(15 * MINUTE);
  });

  it('uses an absolute deadline even when rendering stops', () => {
    const state = run();
    expect(remainingMs(state, NOW + 17 * MINUTE + 401)).toBe(8 * MINUTE - 401);
    expect(remainingMs(state, NOW + 30 * MINUTE)).toBe(0);
    expect(state.remainingMs).toBe(25 * MINUTE);
  });

  it('pauses without losing time and resumes after an arbitrary wait', () => {
    let state = reduce(run(), { type: 'pause' }, NOW + 7 * MINUTE);
    expect(state.remainingMs).toBe(18 * MINUTE);
    expect(remainingMs(state, NOW + 100 * MINUTE)).toBe(18 * MINUTE);
    state = run(state, NOW + 100 * MINUTE);
    expect(state.endsAt).toBe(NOW + 118 * MINUTE);
    state = finish(state);
    expect(state.sessions[0].durationMs).toBe(25 * MINUTE);
    expect(state.sessions[0].startedAt).toBe(NOW);
  });

  it('records a completed interval exactly once', () => {
    const first = finish(run());
    const second = reconcile(first, NOW + 100 * MINUTE);
    expect(first.sessions).toHaveLength(1);
    expect(second).toBe(first);
    expect(first).toMatchObject({ mode: 'shortBreak', status: 'idle', cycleCount: 1 });
  });

  it('counts a late wake at its original deadline', () => {
    const state = reconcile(run(), NOW + 120 * MINUTE);
    expect(state.sessions[0].completedAt).toBe(NOW + 25 * MINUTE);
    expect(state.sessions).toHaveLength(1);
  });

  it('auto-starts the next interval from wake time without fabricating sessions', () => {
    const configured = reduce(fresh(), { type: 'update-settings', settings: { autoStartBreaks: true, autoStartFocus: true } }, NOW);
    const state = reconcile(run(configured), NOW + 24 * 60 * MINUTE);
    expect(state.sessions).toHaveLength(1);
    expect(state).toMatchObject({ mode: 'shortBreak', status: 'running' });
    expect(remainingMs(state, NOW + 24 * 60 * MINUTE)).toBe(5 * MINUTE);
  });

  it('returns to focus after a completed break without adding a focus session', () => {
    const state = finish(run(finish(run()), NOW + 30 * MINUTE));
    expect(state).toMatchObject({ mode: 'focus', status: 'idle', cycleCount: 1 });
    expect(state.sessions).toHaveLength(1);
  });

  it('offers a long break after every fourth completed focus', () => {
    let state = fresh();
    let now = NOW;
    for (let round = 1; round <= 8; round++) {
      state = finish(run(state, now));
      expect(state.mode).toBe(round % 4 === 0 ? 'longBreak' : 'shortBreak');
      state = reduce(state, { type: 'skip' }, now + 25 * MINUTE);
      now += 30 * MINUTE;
    }
    expect(state.sessions).toHaveLength(8);
  });

  it('does not count skipped or reset focus sessions', () => {
    const skipped = reduce(run(), { type: 'skip' }, NOW + MINUTE);
    const reset = reduce(run(), { type: 'reset' }, NOW + MINUTE);
    expect(skipped).toMatchObject({ mode: 'shortBreak', status: 'idle', cycleCount: 0, sessions: [] });
    expect(reset).toMatchObject({ mode: 'focus', status: 'idle', remainingMs: 25 * MINUTE, sessions: [] });
  });

  it('starts a manually selected mode fresh and keeps selecting the same mode harmless', () => {
    const state = run();
    expect(reduce(state, { type: 'set-mode', mode: 'focus' }, NOW + MINUTE)).toBe(state);
    expect(reduce(state, { type: 'set-mode', mode: 'longBreak' }, NOW + MINUTE)).toMatchObject({ mode: 'longBreak', status: 'idle', remainingMs: 15 * MINUTE });
  });

  it('preserves an active duration when preferences change', () => {
    let state = reduce(run(), { type: 'update-settings', settings: { focusMinutes: 50 } }, NOW + MINUTE);
    expect(state.totalMs).toBe(25 * MINUTE);
    expect(state.endsAt).toBe(NOW + 25 * MINUTE);
    state = finish(state);
    expect(state.sessions[0].durationMs).toBe(25 * MINUTE);
    expect(reduce(state, { type: 'skip' }, NOW + 26 * MINUTE).totalMs).toBe(50 * MINUTE);
  });

  it('applies duration preferences to an idle timer immediately', () => {
    expect(reduce(fresh(), { type: 'update-settings', settings: { focusMinutes: 40 } }, NOW)).toMatchObject({ totalMs: 40 * MINUTE, remainingMs: 40 * MINUTE });
  });
});

describe('tasks and history', () => {
  it('adds a trimmed task and selects it for focus', () => {
    const state = reduce(fresh(), { type: 'add-task', title: '  Write   the outline  ' }, NOW);
    expect(state.tasks[0].title).toBe('Write the outline');
    expect(state.activeTaskId).toBe(state.tasks[0].id);
    expect(reduce(state, { type: 'add-task', title: '  ' }, NOW)).toBe(state);
  });

  it.each(['😀', '👨‍👩‍👧‍👦', '🇺🇸', 'e\u0301'])('keeps the final grapheme whole at the title limit: %s', (grapheme) => {
    const fits = 'a'.repeat(120 - grapheme.length) + grapheme;
    const fitsState = reduce(fresh(), { type: 'add-task', title: fits + 'extra' }, NOW);
    expect(fitsState.tasks[0].title).toBe(fits);
    expect(fitsState.tasks[0].title.length).toBe(120);
    const prefix = 'a'.repeat(121 - grapheme.length);
    const exceedsState = reduce(fresh(), { type: 'add-task', title: prefix + grapheme + 'extra' }, NOW);
    expect(exceedsState.tasks[0].title).toBe(prefix);
    expect(exceedsState.tasks[0].title.length).toBeLessThanOrEqual(120);
  });

  it('uses grapheme-safe truncation for renames and restored history', () => {
    const title = 'a'.repeat(119) + '👩🏽‍💻';
    let state = reduce(fresh(), { type: 'add-task', title: 'Original' }, NOW);
    state = reduce(state, { type: 'rename-task', id: state.tasks[0].id, title }, NOW);
    expect(state.tasks[0].title).toBe('a'.repeat(119));
    const session = finish(run()).sessions[0];
    const restored = hydrateState({ ...fresh(), sessions: [{ ...session, taskTitle: title }] }, NOW + 30 * MINUTE);
    expect(restored.sessions[0].taskTitle).toBe('a'.repeat(119));
  });

  it('removes malformed surrogate code units without harming valid emoji', () => {
    const state = reduce(fresh(), { type: 'add-task', title: '\uD83DWrite 😀\uDC00' }, NOW);
    expect(state.tasks[0].title).toBe('Write 😀');
  });

  it('keeps task IDs unique even when actions have the same timestamp', () => {
    let state = fresh();
    for (let index = 0; index < 5; index++) state = reduce(state, { type: 'add-task', title: 'Task' }, NOW);
    state = reduce(state, { type: 'delete-task', id: state.tasks[1].id }, NOW);
    state = reduce(state, { type: 'add-task', title: 'Another task' }, NOW);
    expect(new Set(state.tasks.map((task) => task.id)).size).toBe(5);
  });

  it('moves focus to another open task when the selected task is completed', () => {
    let state = reduce(fresh(), { type: 'add-task', title: 'First' }, NOW);
    state = reduce(state, { type: 'add-task', title: 'Second' }, NOW);
    state = reduce(state, { type: 'toggle-task', id: state.tasks[0].id }, NOW);
    expect(state.activeTaskId).toBe(state.tasks[1].id);
    state = reduce(state, { type: 'delete-task', id: state.tasks[1].id }, NOW);
    expect(state.activeTaskId).toBeNull();
  });

  it('preserves task names in history after tasks are renamed or deleted', () => {
    let state = reduce(fresh(), { type: 'add-task', title: 'First draft' }, NOW);
    state = finish(run(state));
    state = reduce(state, { type: 'rename-task', id: state.tasks[0].id, title: 'Final draft' }, NOW + 26 * MINUTE);
    state = reduce(state, { type: 'delete-task', id: state.tasks[0].id }, NOW + 26 * MINUTE);
    expect(state.sessions[0].taskTitle).toBe('First draft');
  });

  it('credits the original task when completion automatically selects the next task', () => {
    let state = reduce(fresh(), { type: 'add-task', title: 'First draft' }, NOW);
    state = reduce(state, { type: 'add-task', title: 'Send the draft' }, NOW);
    state = run(state);
    const focusedId = state.activeTaskId!;
    state = reduce(state, { type: 'toggle-task', id: focusedId }, NOW + MINUTE);
    expect(state.activeTaskId).toBe(state.tasks[1].id);
    expect(state.sessionTask).toEqual({ id: focusedId, title: 'First draft' });
    state = finish(state);
    expect(state.sessions[0]).toMatchObject({ taskId: focusedId, taskTitle: 'First draft' });
    expect(state.sessionTask).toBeNull();
  });

  it('keeps attribution through deletion, pause, storage reload, and resume', () => {
    let state = run(reduce(fresh(), { type: 'add-task', title: 'Write the outline' }, NOW));
    const focusedId = state.activeTaskId!;
    state = reduce(state, { type: 'delete-task', id: focusedId }, NOW + MINUTE);
    state = reduce(state, { type: 'pause' }, NOW + 2 * MINUTE);
    state = hydrateState(JSON.parse(JSON.stringify(state)), NOW + 3 * MINUTE);
    state = finish(run(state, NOW + 4 * MINUTE));
    expect(state.sessions[0]).toMatchObject({ taskId: focusedId, taskTitle: 'Write the outline' });
  });

  it('lets an explicit task selection reassign an active focus session', () => {
    let state = reduce(fresh(), { type: 'add-task', title: 'First' }, NOW);
    state = reduce(state, { type: 'add-task', title: 'Second' }, NOW);
    state = run(state);
    state = reduce(state, { type: 'select-task', id: state.tasks[1].id }, NOW + MINUTE);
    state = reduce(state, { type: 'rename-task', id: state.tasks[1].id, title: 'Second draft' }, NOW + MINUTE);
    expect(finish(state).sessions[0].taskTitle).toBe('Second draft');
    state = reduce(state, { type: 'select-task', id: null }, NOW + MINUTE);
    expect(finish(state).sessions[0]).toMatchObject({ taskId: null, taskTitle: '' });
  });

  it('does not select a task when an unrelated task changes after an explicit deselection', () => {
    let state = reduce(fresh(), { type: 'add-task', title: 'First' }, NOW);
    state = reduce(state, { type: 'add-task', title: 'Second' }, NOW);
    state = reduce(state, { type: 'select-task', id: null }, NOW);
    state = reduce(state, { type: 'toggle-task', id: state.tasks[0].id }, NOW);
    expect(state.activeTaskId).toBeNull();
    state = reduce(state, { type: 'delete-task', id: state.tasks[0].id }, NOW);
    expect(state.activeTaskId).toBeNull();
  });

  it('assigns the first added task to an untitled active interval', () => {
    const state = reduce(run(), { type: 'add-task', title: 'An intention' }, NOW + MINUTE);
    expect(finish(state).sessions[0].taskTitle).toBe('An intention');
  });

  it('clears completed tasks without touching unfinished tasks or history', () => {
    let state = reduce(fresh(), { type: 'add-task', title: 'First' }, NOW);
    state = reduce(state, { type: 'add-task', title: 'Second' }, NOW);
    state = finish(run(state));
    state = reduce(state, { type: 'toggle-task', id: state.tasks[0].id }, NOW + 26 * MINUTE);
    state = reduce(state, { type: 'clear-completed' }, NOW + 26 * MINUTE);
    expect(state.tasks.map((task) => task.title)).toEqual(['Second']);
    expect(state.sessions).toHaveLength(1);
  });

  it('caps retained sessions and tasks', () => {
    let state = fresh();
    for (let index = 0; index < 110; index++) state = reduce(state, { type: 'add-task', title: `Task ${index}` }, NOW + index);
    expect(state.tasks).toHaveLength(100);
    const session = finish(run()).sessions[0];
    state = { ...run(), sessions: Array.from({ length: 2000 }, (_, index) => ({ ...session, id: `old-${index}` })) };
    expect(finish(state).sessions).toHaveLength(2000);
    expect(finish(state).sessions[0].id).toBe('old-1');
  });
});

describe('storage validation', () => {
  it.each([null, undefined, [], 'broken', { version: 2 }])('recovers safely from invalid storage: %j', (value) => {
    expect(hydrateState(value, NOW)).toEqual(fresh());
  });

  it('clamps preferences and rejects non-finite values', () => {
    const state = hydrateState({ ...fresh(), settings: { focusMinutes: 900, shortBreakMinutes: -20, longBreakMinutes: NaN, dailyGoal: 500, theme: 'unknown', sound: 'false' } }, NOW);
    expect(state.settings).toMatchObject({ focusMinutes: 120, shortBreakMinutes: 1, longBreakMinutes: 15, dailyGoal: 12, theme: DEFAULT_SETTINGS.theme, sound: true });
  });

  it('drops malformed and duplicate records and invalid selected tasks', () => {
    const task = { id: 'task', title: 'Keep', completed: false, createdAt: NOW };
    const session = finish(run()).sessions[0];
    const state = hydrateState({ ...fresh(), tasks: [null, task, task, { id: 'empty', title: '' }], sessions: [session, session, { ...session, id: 'bad', durationMs: Infinity }], activeTaskId: 'missing' }, NOW + 30 * MINUTE);
    expect(state.tasks).toEqual([task]);
    expect(state.sessions).toEqual([session]);
    expect(state.activeTaskId).toBeNull();
  });

  it('preserves an expired deadline so the runtime can deliver completion feedback', () => {
    const state = hydrateState(run(), NOW + 30 * MINUTE);
    expect(state.status).toBe('running');
    expect(state.sessions).toHaveLength(0);
    expect(reconcile(state, NOW + 30 * MINUTE).sessions).toHaveLength(1);
  });

  it('resets a running timer that has no valid deadline', () => {
    expect(hydrateState({ ...run(), endsAt: null }, NOW)).toMatchObject({ status: 'idle', endsAt: null, remainingMs: 25 * MINUTE });
  });

  it('round-trips paused timers and stable active durations', () => {
    let state = reduce(run(), { type: 'pause' }, NOW + 5 * MINUTE);
    state = reduce(state, { type: 'update-settings', settings: { focusMinutes: 50 } }, NOW + 6 * MINUTE);
    expect(hydrateState(JSON.parse(JSON.stringify(state)), NOW + 6 * MINUTE)).toEqual(state);
  });

  it('upgrades existing running state with the current task without overriding explicit untitled sessions', () => {
    const state = run(reduce(fresh(), { type: 'add-task', title: 'Existing task' }, NOW));
    const legacy = { ...state, sessionTask: undefined };
    expect(hydrateState(legacy, NOW).sessionTask).toEqual(state.sessionTask);
    expect(hydrateState({ ...legacy, sessionTask: null }, NOW).sessionTask).toBeNull();
  });
});

describe('local daily progress', () => {
  it('assigns a session to the local day it finished, including midnight', () => {
    const midnight = new Date(2026, 5, 11, 0, 10).getTime();
    const state = finish(run(fresh(), midnight - 25 * MINUTE));
    expect(statsForDay(state, midnight)).toEqual({ sessions: 1, minutes: 25 });
    expect(statsForDay(state, midnight - 60 * MINUTE)).toEqual({ sessions: 0, minutes: 0 });
    expect(dateKey(midnight)).toBe('2026-06-11');
  });

  it('returns seven consecutive local dates with today last', () => {
    const state = finish(run());
    const week = weekStats(state, NOW + 30 * MINUTE);
    expect(week).toHaveLength(7);
    expect(week[0].date).toBe('2026-06-04');
    expect(week[6]).toMatchObject({ date: '2026-06-10', sessions: 1, minutes: 25 });
  });
});
