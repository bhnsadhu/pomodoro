import { useEffect, useState, type ReactNode } from 'react';
import { Check, ChevronRight, Download, Github, Keyboard, Monitor, Moon, Sun } from 'lucide-react';
import type { Action, AppState, Settings as Preferences } from '../src/lib/model';
import { chime, enableChime } from './useTimer';

const lengths = [
  ['focusMinutes', 'Focus', 'Focus duration', 120],
  ['shortBreakMinutes', 'Short break', 'Short break duration', 60],
  ['longBreakMinutes', 'Long break', 'Long break duration', 60],
  ['longBreakEvery', 'Long break after', 'Long break interval', 12],
  ['dailyGoal', 'Daily goal', 'Daily goal', 12],
] as const;
const themes = [['light', Sun], ['dark', Moon], ['system', Monitor]] as const;

function NumberField({ label, value, max, save }: {
  label: string; value: number; max: number; save: (value: number) => void;
}) {
  const [input, setInput] = useState(String(value));
  useEffect(() => setInput(String(value)), [value]);
  function commit() {
    const next = input.trim() ? Math.max(1, Math.min(max, Math.round(Number(input)))) : value;
    setInput(String(next));
    if (next !== value) save(next);
  }
  return <input aria-label={label} type="number" inputMode="numeric" value={input} min={1} max={max}
    onChange={event => setInput(event.target.value)} onBlur={commit}
    onKeyDown={event => { if (event.key === 'Enter') event.currentTarget.blur(); }} />;
}

function Switch({ label, on, toggle }: { label: string; on: boolean; toggle: () => void }) {
  return <button className="setting" role="switch" aria-checked={on} onClick={toggle}>
    {label}<span className="switch"><span /></span>
  </button>;
}

function exportData(state: AppState) {
  const data = JSON.stringify({ exportedAt: new Date().toISOString(), ...state }, null, 2);
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([data], { type: 'application/json' }));
  a.download = 'pomodoro-data.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function Settings({ state, dispatch, shortcuts }: {
  state: AppState; dispatch: (action: Action) => Promise<void>; shortcuts: () => void;
}) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState('');
  const prefs = state.settings;
  const set = (settings: Partial<Preferences>) => void dispatch({ type: 'update-settings', settings });
  async function notify() {
    setError('');
    if (prefs.notifications) return set({ notifications: false });
    try {
      if (await Notification.requestPermission() === 'granted') return set({ notifications: true });
    } catch { /* Permission requests can be unavailable in embedded browsers. */ }
    setError('Allow notifications for this site in your browser settings to turn them on.');
  }
  return <>
    <div className="preferences">
      {lengths.map(([key, name, label, max]) => (
        <label key={key} className="setting">{name}
          <span className="duration">
            <NumberField label={label} max={max} value={prefs[key]} save={n => set({ [key]: n })} />
            {max > 12 ? 'min' : prefs[key] === 1 ? 'session' : 'sessions'}
          </span>
        </label>
      ))}
    </div>
    {state.status !== 'idle' && <p>New durations apply when you reset or start the next session.</p>}
    <h3>Playback</h3>
    <div className="preferences">
      <Switch label="Automatically start breaks" on={prefs.autoStartBreaks} toggle={() => set({ autoStartBreaks: !prefs.autoStartBreaks })} />
      <Switch label="Automatically start focus" on={prefs.autoStartFocus} toggle={() => set({ autoStartFocus: !prefs.autoStartFocus })} />
      <Switch label="Completion chime" on={prefs.sound} toggle={() => {
        if (!prefs.sound) { enableChime(); chime(); }
        set({ sound: !prefs.sound });
      }} />
      {'Notification' in window && <Switch label="Desktop notifications" on={prefs.notifications} toggle={notify} />}
    </div>
    {error && <p role="alert">{error}</p>}
    <h3>Display</h3>
    <div className="preferences">
      <div className="setting">Panel theme
        <div className="themes" role="group" aria-label="Panel theme">
          {themes.map(([theme, Icon]) => <button key={theme} aria-pressed={prefs.theme === theme}
            aria-label={theme[0].toUpperCase() + theme.slice(1) + ' theme'} onClick={() => set({ theme })}>
            <Icon size={17} />
          </button>)}
        </div>
      </div>
      <button className="setting" onClick={shortcuts}><Keyboard size={18} />Keyboard shortcuts<ChevronRight size={17} /></button>
    </div>
    <h3>Data</h3>
    <div className="preferences">
      <button className="setting" onClick={() => exportData(state)}>Export data<Download size={17} /></button>
      {!confirm ? <button className="setting danger" disabled={!state.sessions.length} onClick={() => setConfirm(true)}>
        Clear history<ChevronRight size={17} />
      </button> : <div className="confirmation">
        <p>Delete all recorded sessions? Your tasks and settings will stay.</p>
        <button onClick={() => setConfirm(false)}>Keep history</button>
        <button className="danger" onClick={() => {
          void dispatch({ type: 'clear-history' }); setConfirm(false);
        }}>Clear history</button>
      </div>}
    </div>
    <div className="local"><Check size={16} />Saved in this browser
      <a href="https://github.com/bhnsadhu/pomodoro" target="_blank" rel="noreferrer" aria-label="View source on GitHub"><Github size={18} /></a>
    </div>
  </>;
}

function Shortcut({ children, keys }: { children: ReactNode; keys: string[] }) {
  return <div className="setting">{children}<span>{keys.map(key => <kbd key={key}>{key}</kbd>)}</span></div>;
}

export function Shortcuts() {
  return <div className="preferences">
    <Shortcut keys={['Space']}>Start or pause</Shortcut>
    <Shortcut keys={['Shift', 'R']}>Reset timer</Shortcut>
    <Shortcut keys={['?']}>Keyboard shortcuts</Shortcut>
    <Shortcut keys={['Esc']}>Close panel</Shortcut>
  </div>;
}
