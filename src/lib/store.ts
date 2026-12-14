import { useEffect, useSyncExternalStore } from 'react';
import { createInitialState, hydrateState, reconcile, reduce, type Action, type AppState } from './model';

const STORAGE_KEY = 'pomo-state';
export const isExtension = typeof chrome !== 'undefined' && !!chrome.runtime?.id;

type Snapshot = { state: AppState | null; error: string | null };
let snapshot: Snapshot = { state: null, error: null };
let started = false;
let pending: Promise<unknown> = Promise.resolve();
let refreshPending = false;
const subscribers = new Set<() => void>();

function emit(state: AppState | null, error: string | null = null) {
  snapshot = { state, error };
  subscribers.forEach(listener => listener());
}

function fail(error: unknown) {
  const message = error instanceof Error ? error.message : 'Pomodoro could not save this change. Please try again.';
  emit(snapshot.state, message);
}

function serialize<T>(operation: () => Promise<T>): Promise<T> {
  const next = pending.then(operation, operation);
  pending = next.catch(() => undefined);
  return next;
}

function readLocalState(now: number): AppState {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) return createInitialState();
  try {
    return hydrateState(JSON.parse(raw), now);
  } catch {
    return createInitialState();
  }
}

async function updateLocal(action?: Action): Promise<AppState> {
  const update = async () => {
    const now = Date.now();
    const before = readLocalState(now);
    const reconciled = reconcile(before, now);
    const state = action ? reduce(reconciled, action, now) : reconciled;
    const serialized = JSON.stringify(state);
    if (localStorage.getItem(STORAGE_KEY) !== serialized) localStorage.setItem(STORAGE_KEY, serialized);
    emit(state);
    return state;
  };

  // The timer may be open in multiple tabs. Web Locks prevents a stale
  // tab from overwriting a session completed or a task added in another tab.
  return navigator.locks ? navigator.locks.request('pomo-state-update', update) : update();
}

async function updateExtension(action?: Action): Promise<AppState> {
  const response = await chrome.runtime.sendMessage(
    action ? { type: 'POMO_ACTION', action } : { type: 'POMO_GET_STATE' },
  ) as { state?: unknown; error?: string } | undefined;
  if (response?.error) throw new Error(response.error);
  if (!response?.state) throw new Error('Pomodoro could not connect to its timer. Reopen the extension to try again.');
  const state = hydrateState(response.state, Date.now());
  emit(state);
  return state;
}

async function refresh() {
  if (refreshPending) return;
  refreshPending = true;
  try {
    await serialize(() => isExtension ? updateExtension() : updateLocal());
  } catch (error) {
    fail(error);
  } finally {
    refreshPending = false;
  }
}

async function dispatch(action: Action): Promise<void> {
  try {
    await serialize(() => isExtension ? updateExtension(action) : updateLocal(action));
  } catch (error) {
    fail(error);
  }
}

function subscribe(listener: () => void) {
  subscribers.add(listener);
  return () => subscribers.delete(listener);
}

function boot() {
  if (started) return;
  started = true;
  if (isExtension) {
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area === 'local' && changes[STORAGE_KEY]) {
        emit(hydrateState(changes[STORAGE_KEY].newValue, Date.now()));
      }
    });
  } else {
    window.addEventListener('storage', event => {
      if (event.key === STORAGE_KEY || event.key === null) void refresh();
    });
  }
  window.addEventListener('focus', () => void refresh());
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') void refresh();
  });
  void refresh();
}

export function useAppStore() {
  const current = useSyncExternalStore(subscribe, () => snapshot, () => snapshot);
  useEffect(boot, []);
  useEffect(() => {
    const end = current.state?.endsAt;
    if (end == null) return;
    // Wake at the deadline. Refocusing also reconciles a suspended tab.
    const timeout = window.setTimeout(() => void refresh(), Math.max(0, end - Date.now()));
    return () => clearTimeout(timeout);
  }, [current.state]);
  return { ...current, dispatch, isExtension, clearError: () => emit(snapshot.state) };
}

export async function openWorkspace(): Promise<void> {
  if (isExtension) {
    await chrome.tabs.create({ url: chrome.runtime.getURL('index.html') });
  } else {
    window.open(new URL('index.html', window.location.href), '_blank', 'noopener,noreferrer');
  }
}
