import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { remainingMs, type AppState } from './lib/model';

const idleTitle = document.title;

export function formatClock(ms: number) {
  const seconds = Math.ceil(ms / 1000);
  return [Math.floor(seconds / 60), seconds % 60].map(n => String(n).padStart(2, '0')).join(':');
}

// Update only the clock, in step with the stored deadline even after tab suspension.
export function useClock(state: AppState) {
  const [time, update] = useState(Date.now);
  useLayoutEffect(() => {
    const end = state.endsAt;
    if (end === null) return;
    let timeout: number;
    const tick = () => {
      clearTimeout(timeout);
      const now = Date.now();
      update(now);
      const left = end - now;
      if (left > 0) timeout = window.setTimeout(tick, (left - 1) % 1000 + 1);
    };
    tick();
    document.addEventListener('visibilitychange', tick);
    return () => {
      clearTimeout(timeout);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [state.endsAt]);

  const clock = formatClock(remainingMs(state, time));
  useEffect(() => {
    const phase = state.status === 'paused' ? 'Paused' : state.mode === 'focus' ? 'Focus' : 'Break';
    document.title = state.status === 'idle' ? idleTitle : `${clock} · ${phase} · Pomodoro`;
  }, [clock, state.mode, state.status]);
  return clock;
}

let context: AudioContext | undefined;

export function enableChime() {
  try {
    context ??= new AudioContext();
    void context.resume().catch(() => undefined);
  } catch {
    // Browsers without Web Audio still show the completion message.
  }
}

export function chime() {
  const ctx = context;
  if (!ctx || ctx.state !== 'running') return;
  [523.25, 659.25, 783.99].forEach((frequency, i) => {
    const note = new OscillatorNode(ctx, { frequency });
    const gain = new GainNode(ctx, { gain: 0 });
    const start = ctx.currentTime + i * 0.18;
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(0.075, start + 0.025);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 1.5);
    note.connect(gain).connect(ctx.destination);
    note.start(start);
    note.stop(start + 1.6);
  });
}

export function useCompletion(state: AppState, notify: (message: string) => void) {
  const previous = useRef(state);
  useEffect(() => {
    // A reloaded tab can recover the deadline, but audio may need a new gesture.
    if (state.status !== 'running' || !state.settings.sound || context?.state === 'running') return;
    window.addEventListener('pointerup', enableChime, { once: true });
    window.addEventListener('keydown', enableChime, { once: true });
    return () => {
      window.removeEventListener('pointerup', enableChime);
      window.removeEventListener('keydown', enableChime);
    };
  }, [state.status, state.settings.sound]);

  useEffect(() => {
    const before = previous.current;
    previous.current = state;
    if (!before.endsAt || before.endsAt > Date.now() || before.mode === state.mode) return;
    const message = before.mode === 'focus' ? 'Focus complete. Time for a break.' : 'Break complete. Time to focus.';
    notify(message);
    const audible = state.settings.sound && context?.state === 'running';
    if (audible) chime();
    if (state.settings.notifications && 'Notification' in window && Notification.permission === 'granted') {
      try {
        new Notification(message, { tag: 'pomo-session', icon: '/icon-192.png', silent: audible });
      } catch {
        // Some mobile browsers only support notifications from installed apps.
      }
    }
  }, [state, notify]);
}

// Keep the pause action discoverable. Only the secondary controls recede.
export function useQuietMode(running: boolean) {
  const [quiet, setQuiet] = useState(false);
  useEffect(() => {
    if (!running) {
      setQuiet(false);
      return;
    }
    let timer: number;
    const wake = () => {
      clearTimeout(timer);
      setQuiet(false);
      timer = window.setTimeout(() => setQuiet(true), 4500);
    };
    const events = ['pointermove', 'pointerdown', 'keydown', 'focusin'];
    events.forEach(event => window.addEventListener(event, wake));
    wake();
    return () => {
      clearTimeout(timer);
      events.forEach(event => window.removeEventListener(event, wake));
    };
  }, [running]);
  return quiet && running;
}
