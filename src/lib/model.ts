export type Mode = 'focus' | 'shortBreak' | 'longBreak';
export type TimerStatus = 'idle' | 'running' | 'paused';

export interface Settings {
  focusMinutes: number;
  shortBreakMinutes: number;
  longBreakMinutes: number;
  longBreakEvery: number;
  dailyGoal: number;
  autoStartBreaks: boolean;
  autoStartFocus: boolean;
  notifications: boolean;
  sound: boolean;
  theme: 'system' | 'light' | 'dark';
}

export interface Task {
  id: string;
  title: string;
  completed: boolean;
  createdAt: number;
}

export interface Session {
  id: string;
  taskId: string | null;
  taskTitle: string;
  startedAt: number;
  completedAt: number;
  durationMs: number;
}

export interface AppState {
  version: 1;
  mode: Mode;
  status: TimerStatus;
  remainingMs: number;
  totalMs: number;
  endsAt: number | null;
  startedAt: number | null;
  cycleCount: number;
  activeTaskId: string | null;
  sessionTask: { id: string; title: string } | null;
  tasks: Task[];
  sessions: Session[];
  settings: Settings;
}

export type Action =
  | { type: 'start' | 'pause' | 'reset' | 'skip' }
  | { type: 'set-mode'; mode: Mode }
  | { type: 'update-settings'; settings: Partial<Settings> }
  | { type: 'add-task'; title: string }
  | { type: 'toggle-task' | 'delete-task'; id: string }
  | { type: 'select-task'; id: string | null }
  | { type: 'rename-task'; id: string; title: string }
  | { type: 'clear-completed' | 'clear-history' };

export const DEFAULT_SETTINGS: Readonly<Settings> = Object.freeze({
  focusMinutes: 25,
  shortBreakMinutes: 5,
  longBreakMinutes: 15,
  longBreakEvery: 4,
  dailyGoal: 4,
  autoStartBreaks: false,
  autoStartFocus: false,
  notifications: false,
  sound: true,
  theme: 'dark',
});

const MINUTE = 60_000;
const MAX_TASKS = 100;
const MAX_SESSIONS = 2_000;
const titleSegments = new Intl.Segmenter(undefined, { granularity: 'grapheme' });

export function durationMs(mode: Mode, settings: Settings): number {
  const minutes = mode === 'focus'
    ? settings.focusMinutes
    : mode === 'shortBreak' ? settings.shortBreakMinutes : settings.longBreakMinutes;
  return minutes * MINUTE;
}

export function createInitialState(_now = Date.now()): AppState {
  const settings = { ...DEFAULT_SETTINGS };
  return {
    version: 1,
    mode: 'focus',
    status: 'idle',
    remainingMs: durationMs('focus', settings),
    totalMs: durationMs('focus', settings),
    endsAt: null,
    startedAt: null,
    cycleCount: 0,
    activeTaskId: null,
    sessionTask: null,
    tasks: [],
    sessions: [],
    settings,
  };
}

export function remainingMs(state: AppState, now = Date.now()): number {
  return state.status === 'running' && state.endsAt !== null
    ? Math.min(state.totalMs, Math.max(0, state.endsAt - now))
    : state.remainingMs;
}

function ready(state: AppState, mode: Mode): AppState {
  const totalMs = durationMs(mode, state.settings);
  return { ...state, mode, status: 'idle', totalMs, remainingMs: totalMs, endsAt: null, startedAt: null, sessionTask: null };
}

function selectedTask(state: AppState): AppState['sessionTask'] {
  const task = state.tasks.find((item) => item.id === state.activeTaskId && !item.completed);
  return task ? { id: task.id, title: task.title } : null;
}

function nextMode(state: AppState): Mode {
  if (state.mode !== 'focus') return 'focus';
  return state.cycleCount > 0 && state.cycleCount % state.settings.longBreakEvery === 0
    ? 'longBreak' : 'shortBreak';
}

function start(state: AppState, now: number): AppState {
  if (state.status === 'running') return state;
  const duration = state.remainingMs > 0 ? state.remainingMs : state.totalMs;
  return {
    ...state,
    status: 'running',
    remainingMs: duration,
    startedAt: state.startedAt ?? now,
    endsAt: now + duration,
    sessionTask: state.mode === 'focus'
      ? state.status === 'paused' ? state.sessionTask : selectedTask(state)
      : null,
  };
}

/** Complete at most one elapsed interval. Sleeping devices never earn imaginary sessions. */
export function reconcile(state: AppState, now = Date.now()): AppState {
  if (state.status !== 'running' || state.endsAt === null || now < state.endsAt) return state;

  let completed = state;
  if (state.mode === 'focus') {
    const startedAt = Math.min(state.startedAt ?? state.endsAt - state.totalMs, state.endsAt);
    const session: Session = {
      id: `session-${startedAt}-${state.endsAt}`,
      taskId: state.sessionTask?.id ?? null,
      taskTitle: state.sessionTask?.title ?? '',
      startedAt,
      completedAt: state.endsAt,
      durationMs: state.totalMs,
    };
    completed = {
      ...state,
      cycleCount: state.cycleCount + 1,
      sessions: [...state.sessions, session].slice(-MAX_SESSIONS),
    };
  }

  const next = ready(completed, nextMode(completed));
  const autoStart = next.mode === 'focus' ? next.settings.autoStartFocus : next.settings.autoStartBreaks;
  return autoStart ? start(next, now) : next;
}

function integer(value: unknown, fallback: number, min: number, max: number): number {
  return typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, Math.round(value))) : fallback;
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown> : null;
}

function settingsFrom(value: unknown, fallback: Settings = { ...DEFAULT_SETTINGS }): Settings {
  const raw = record(value) ?? {};
  const flag = (key: keyof Settings): boolean => typeof raw[key] === 'boolean'
    ? raw[key] as boolean : fallback[key] as boolean;
  return {
    focusMinutes: integer(raw.focusMinutes, fallback.focusMinutes, 1, 120),
    shortBreakMinutes: integer(raw.shortBreakMinutes, fallback.shortBreakMinutes, 1, 60),
    longBreakMinutes: integer(raw.longBreakMinutes, fallback.longBreakMinutes, 1, 60),
    longBreakEvery: integer(raw.longBreakEvery, fallback.longBreakEvery, 1, 12),
    dailyGoal: integer(raw.dailyGoal, fallback.dailyGoal, 1, 12),
    autoStartBreaks: flag('autoStartBreaks'),
    autoStartFocus: flag('autoStartFocus'),
    notifications: flag('notifications'),
    sound: flag('sound'),
    theme: raw.theme === 'system' || raw.theme === 'light' || raw.theme === 'dark' ? raw.theme : fallback.theme,
  };
}

function cleanTitle(value: unknown): string {
  if (typeof value !== 'string') return '';
  const title = value
    .replace(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g, '')
    .trim().replace(/\s+/g, ' ');
  if (title.length <= 120) return title;
  let end = 0;
  for (const part of titleSegments.segment(title)) {
    const nextEnd = part.index + part.segment.length;
    if (nextEnd > 120) break;
    end = nextEnd;
  }
  return title.slice(0, end).trimEnd();
}

function validId(value: unknown): value is string {
  return typeof value === 'string' && value.length > 0 && value.length <= 160;
}

function validTimestamp(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= 8_640_000_000_000_000;
}

function selectAvailableTask(state: AppState, tasks: Task[]): string | null {
  if (state.activeTaskId === null) return null;
  return tasks.some((task) => task.id === state.activeTaskId && !task.completed)
    ? state.activeTaskId : tasks.find((task) => !task.completed)?.id ?? null;
}

/** Normalize untrusted storage without consuming a completion notification. */
export function hydrateState(value: unknown, now = Date.now()): AppState {
  const raw = record(value);
  if (!raw || raw.version !== 1) return createInitialState(now);
  const settings = settingsFrom(raw.settings);
  const mode: Mode = raw.mode === 'shortBreak' || raw.mode === 'longBreak' ? raw.mode : 'focus';
  const status: TimerStatus = raw.status === 'running' || raw.status === 'paused' ? raw.status : 'idle';
  const totalMs = integer(raw.totalMs, durationMs(mode, settings), MINUTE, 120 * MINUTE);
  const tasks: Task[] = [];
  const taskIds = new Set<string>();
  if (Array.isArray(raw.tasks)) {
    for (const candidate of raw.tasks.slice(0, MAX_TASKS)) {
      const task = record(candidate);
      if (!task || !validId(task.id) || taskIds.has(task.id) || !cleanTitle(task.title)) continue;
      tasks.push({
        id: task.id,
        title: cleanTitle(task.title),
        completed: task.completed === true,
        createdAt: validTimestamp(task.createdAt) ? task.createdAt : now,
      });
      taskIds.add(task.id);
    }
  }
  const sessions: Session[] = [];
  const sessionIds = new Set<string>();
  if (Array.isArray(raw.sessions)) {
    for (const candidate of raw.sessions.slice(-MAX_SESSIONS)) {
      const session = record(candidate);
      if (!session || !validId(session.id) || sessionIds.has(session.id)
        || !validTimestamp(session.startedAt) || !validTimestamp(session.completedAt)
        || session.completedAt < session.startedAt
        || typeof session.durationMs !== 'number' || !Number.isFinite(session.durationMs)
        || session.durationMs <= 0 || session.durationMs > 120 * MINUTE) continue;
      sessions.push({
        id: session.id,
        taskId: validId(session.taskId) ? session.taskId : null,
        taskTitle: cleanTitle(session.taskTitle),
        startedAt: session.startedAt,
        completedAt: session.completedAt,
        durationMs: session.durationMs,
      });
      sessionIds.add(session.id);
    }
  }
  const activeTaskId = typeof raw.activeTaskId === 'string'
    && tasks.some((task) => task.id === raw.activeTaskId && !task.completed) ? raw.activeTaskId : null;
  const savedTask = record(raw.sessionTask);
  const legacyTask = tasks.find((task) => task.id === activeTaskId);
  const sessionTask = status !== 'idle' && mode === 'focus'
    ? savedTask && validId(savedTask.id) && cleanTitle(savedTask.title)
      ? { id: savedTask.id, title: cleanTitle(savedTask.title) }
      : raw.sessionTask === undefined && legacyTask ? { id: legacyTask.id, title: legacyTask.title } : null
    : null;
  const state: AppState = {
    version: 1,
    mode,
    status,
    settings,
    totalMs,
    remainingMs: integer(raw.remainingMs, totalMs, 0, totalMs),
    endsAt: status === 'running' && validTimestamp(raw.endsAt) ? Math.min(raw.endsAt, now + totalMs) : null,
    startedAt: validTimestamp(raw.startedAt) ? raw.startedAt : null,
    cycleCount: integer(raw.cycleCount, 0, 0, 1_000_000),
    activeTaskId,
    sessionTask,
    tasks,
    sessions,
  };
  if (state.status === 'idle' || (state.status === 'running' && state.endsAt === null)) return ready(state, mode);
  return state;
}

export function reduce(previous: AppState, action: Action, now = Date.now()): AppState {
  const state = reconcile(previous, now);
  switch (action.type) {
    case 'start':
      return start(state, now);
    case 'pause':
      return state.status === 'running'
        ? { ...state, status: 'paused', remainingMs: remainingMs(state, now), endsAt: null }
        : state;
    case 'reset':
      return ready(state, state.mode);
    case 'skip':
      return ready(state, nextMode(state));
    case 'set-mode':
      return action.mode === 'focus' || action.mode === 'shortBreak' || action.mode === 'longBreak'
        ? action.mode === state.mode ? state : ready(state, action.mode)
        : state;
    case 'update-settings': {
      const updated = { ...state, settings: settingsFrom(action.settings, state.settings) };
      return state.status === 'idle' ? ready(updated, state.mode) : updated;
    }
    case 'add-task': {
      const title = cleanTitle(action.title);
      if (!title || state.tasks.length >= MAX_TASKS) return state;
      let suffix = state.tasks.length;
      while (state.tasks.some((task) => task.id === `task-${now}-${suffix}`)) suffix += 1;
      const task: Task = { id: `task-${now}-${suffix}`, title, completed: false, createdAt: now };
      return {
        ...state,
        tasks: [...state.tasks, task],
        activeTaskId: state.activeTaskId ?? task.id,
        sessionTask: state.mode === 'focus' && state.status !== 'idle' && state.activeTaskId === null && state.sessionTask === null
          ? { id: task.id, title: task.title } : state.sessionTask,
      };
    }
    case 'toggle-task': {
      const tasks = state.tasks.map((task) => task.id === action.id ? { ...task, completed: !task.completed } : task);
      return { ...state, tasks, activeTaskId: selectAvailableTask(state, tasks) };
    }
    case 'delete-task': {
      const tasks = state.tasks.filter((task) => task.id !== action.id);
      return { ...state, tasks, activeTaskId: selectAvailableTask(state, tasks) };
    }
    case 'select-task': {
      if (action.id !== null && !state.tasks.some((task) => task.id === action.id && !task.completed)) return state;
      const updated = { ...state, activeTaskId: action.id };
      return {
        ...updated,
        sessionTask: state.mode === 'focus' && state.status !== 'idle' ? selectedTask(updated) : state.sessionTask,
      };
    }
    case 'rename-task': {
      const title = cleanTitle(action.title);
      return title ? {
        ...state,
        tasks: state.tasks.map((task) => task.id === action.id ? { ...task, title } : task),
        sessionTask: state.sessionTask?.id === action.id ? { id: action.id, title } : state.sessionTask,
      } : state;
    }
    case 'clear-completed':
      return { ...state, tasks: state.tasks.filter((task) => !task.completed) };
    case 'clear-history':
      return { ...state, sessions: [] };
    default:
      return state;
  }
}

export function dateKey(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

export function statsForDay(state: AppState, timestamp = Date.now()): { sessions: number; minutes: number } {
  const key = dateKey(timestamp);
  const sessions = state.sessions.filter((session) => dateKey(session.completedAt) === key);
  return { sessions: sessions.length, minutes: Math.round(sessions.reduce((sum, session) => sum + session.durationMs, 0) / MINUTE) };
}

export function weekStats(state: AppState, now = Date.now()): Array<{ date: string; label: string; minutes: number; sessions: number }> {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(now);
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    return {
      date: dateKey(date.getTime()),
      label: date.toLocaleDateString('en-US', { weekday: 'short' }),
      ...statsForDay(state, date.getTime()),
    };
  });
}
