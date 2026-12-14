import {
  createInitialState,
  hydrateState,
  reconcile,
  reduce,
  remainingMs,
  type Action,
  type AppState,
} from './lib/model';

const STORAGE_KEY = 'pomo-state';
const DEADLINE_ALARM = 'pomo-deadline';
const BADGE_ALARM = 'pomo-badge';
const MODE_NAMES = { focus: 'Focus', shortBreak: 'Short break', longBreak: 'Long break' };

// Every entry point shares this queue, including alarms and startup recovery.
// A session is persisted before its notification is emitted.
let queue: Promise<unknown> = Promise.resolve();

function enqueue<T>(operation: () => Promise<T>): Promise<T> {
  const next = queue.then(operation, operation);
  queue = next.catch(() => undefined);
  return next;
}

function reportFailure(error: unknown) {
  console.warn('Pomodoro could not update its timer.', error);
}

function formatTime(milliseconds: number) {
  const seconds = Math.ceil(milliseconds / 1000);
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

async function updateBadge(state: AppState, now: number) {
  const left = remainingMs(state, now);
  const text = state.status === 'running'
    ? String(Math.max(1, Math.ceil(left / 60_000)))
    : state.status === 'paused' ? 'Ⅱ' : '';
  await Promise.all([
    chrome.action.setBadgeText({ text }),
    chrome.action.setBadgeBackgroundColor({ color: state.mode === 'focus' ? '#7D6AA8' : '#598B80' }),
    chrome.action.setTitle({
      title: `Pomodoro · ${MODE_NAMES[state.mode]} · ${formatTime(left)}${state.status === 'paused' ? ' · Paused' : ''}`,
    }),
  ]);
}

async function updateAlarms(state: AppState) {
  if (state.status !== 'running' || state.endsAt === null) {
    await Promise.all([chrome.alarms.clear(DEADLINE_ALARM), chrome.alarms.clear(BADGE_ALARM)]);
    return;
  }

  const [deadline, badge] = await Promise.all([
    chrome.alarms.get(DEADLINE_ALARM),
    chrome.alarms.get(BADGE_ALARM),
  ]);
  if (!deadline || Math.abs(deadline.scheduledTime - state.endsAt) > 500) {
    await chrome.alarms.create(DEADLINE_ALARM, { when: state.endsAt });
  }
  if (!badge) await chrome.alarms.create(BADGE_ALARM, { periodInMinutes: 1 });
}

async function notifyCompletion(before: AppState, after: AppState) {
  if (!before.settings.notifications) return;
  if (!(await chrome.permissions.contains({ permissions: ['notifications'] }))) return;

  const completedFocus = before.mode === 'focus';
  const title = completedFocus ? 'A little progress. A well-earned pause.' : 'Ready for a fresh start?';
  const nextMinutes = Math.round(after.totalMs / 60_000);
  const message = completedFocus
    ? `${nextMinutes} minutes to step away. Your focus session is saved.`
    : 'Your break is finished. Come back when you’re ready.';

  await chrome.notifications.create(`pomo-${before.endsAt}`, {
    type: 'basic',
    iconUrl: chrome.runtime.getURL('icons/icon-128.png'),
    title,
    message,
    silent: !before.settings.sound,
    priority: 0,
  });
}

async function updateState(action?: Action): Promise<AppState> {
  const now = Date.now();
  const stored = await chrome.storage.local.get(STORAGE_KEY);
  const before = stored[STORAGE_KEY] === undefined
    ? createInitialState()
    : hydrateState(stored[STORAGE_KEY], now);
  const completed = before.status === 'running' && before.endsAt !== null && before.endsAt <= now;
  const reconciled = reconcile(before, now);
  const next = action ? reduce(reconciled, action, now) : reconciled;

  if (stored[STORAGE_KEY] === undefined || JSON.stringify(stored[STORAGE_KEY]) !== JSON.stringify(next)) {
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
  }

  // A system notification failure must never undo a saved session.
  await Promise.all([
    updateAlarms(next).catch(reportFailure),
    updateBadge(next, now).catch(reportFailure),
    completed ? notifyCompletion(before, reconciled).catch(reportFailure) : Promise.resolve(),
  ]);
  return next;
}

function isAction(value: unknown): value is Action {
  if (!value || typeof value !== 'object' || !('type' in value)) return false;
  const action = value as Record<string, unknown>;
  switch (action.type) {
    case 'start': case 'pause': case 'reset': case 'skip':
    case 'clear-completed': case 'clear-history':
      return true;
    case 'set-mode':
      return action.mode === 'focus' || action.mode === 'shortBreak' || action.mode === 'longBreak';
    case 'update-settings':
      return !!action.settings && typeof action.settings === 'object' && !Array.isArray(action.settings);
    case 'add-task':
      return typeof action.title === 'string';
    case 'toggle-task': case 'delete-task':
      return typeof action.id === 'string';
    case 'rename-task':
      return typeof action.id === 'string' && typeof action.title === 'string';
    case 'select-task':
      return action.id === null || typeof action.id === 'string';
    default:
      return false;
  }
}

// Register listeners synchronously so a suspended MV3 worker can receive events.
chrome.runtime.onMessage.addListener((message: unknown, sender, sendResponse) => {
  if (sender.id !== chrome.runtime.id || !message || typeof message !== 'object') return false;
  const request = message as Record<string, unknown>;
  if (request.type !== 'POMO_GET_STATE' && request.type !== 'POMO_ACTION') return false;
  if (request.type === 'POMO_ACTION' && !isAction(request.action)) {
    sendResponse({ error: 'That timer action could not be understood.' });
    return false;
  }

  void enqueue(() => updateState(request.type === 'POMO_ACTION' ? request.action as Action : undefined))
    .then(state => sendResponse({ state }))
    .catch(() => sendResponse({ error: 'Pomodoro could not save this change. Please try again.' }));
  return true;
});

chrome.alarms.onAlarm.addListener(alarm => {
  if (alarm.name === DEADLINE_ALARM || alarm.name === BADGE_ALARM) {
    void enqueue(() => updateState()).catch(reportFailure);
  }
});

chrome.runtime.onInstalled.addListener(() => {
  void enqueue(() => updateState()).catch(reportFailure);
});

chrome.runtime.onStartup.addListener(() => {
  void enqueue(() => updateState()).catch(reportFailure);
});

// Alarms can be cleared by a browser restart. Restore them every worker lifetime.
void enqueue(() => updateState()).catch(reportFailure);
