import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import {
  ChartNoAxesColumn, ChevronLeft, ChevronRight, ListChecks, Maximize, Minimize, Pause, Play,
  RotateCcw, Settings2, SkipForward, X,
} from 'lucide-react';
import { useAppStore } from '../src/lib/store';
import type { AppState, Action } from '../src/lib/model';
import { enableChime, useClock, useCompletion, useQuietMode } from './useTimer';
import { Sheet } from './Sheet';
import { Settings, Shortcuts } from './Settings';
import { Soundscapes } from './Soundscapes';
import './style.css';
import { Activity, Tasks } from './Progress';

type Panel = 'Settings' | 'Tasks' | 'Activity' | 'Soundscapes' | 'Keyboard shortcuts';
type Props = { state: AppState; dispatch: (action: Action) => Promise<void> };
const scenes = [
  { id: 'alpine', name: 'Mont Blanc', location: 'French Alps' },
  { id: 'forest', name: 'Olympic Forest', location: 'Washington' },
  { id: 'coast', name: 'Pacific Coast', location: 'Oregon' },
];
const modes = [
  ['focus', 'Focus'], ['shortBreak', 'Short break'], ['longBreak', 'Long break'],
] as const;

function Landscape({ scene }: { scene: number }) {
  const [ready, setReady] = useState(new Set<number>());
  return <div className="scene" aria-hidden="true">
    {scenes.map(({ id }, i) =>
      <img key={id} className={id} src={`/scenes/${id}.webp`} alt=""
        fetchPriority={i === scene ? 'high' : 'low'} decoding="async"
        onLoad={() => setReady(previous => new Set(previous).add(i))}
        data-active={scene === i && ready.has(i)} />
    )}
  </div>;
}

function Clock({ state }: Pick<Props, 'state'>) {
  const clock = useClock(state);
  return <div role="timer" className={clock.length > 5 ? 'clock wide' : 'clock'}
    aria-label={`${modes.find(([mode]) => mode === state.mode)?.[1]} time remaining`}>
    {clock.slice(0, -3)}<span>:</span>{clock.slice(-2)}
  </div>;
}

function Cycle({ state }: Pick<Props, 'state'>) {
  const count = state.settings.longBreakEvery;
  const session = state.mode === 'focus' ? state.cycleCount % count + 1 : (state.cycleCount - 1 + count) % count + 1;
  const number = state.mode === 'focus' || state.cycleCount > 0 ? session : 0;
  return <div className="cycle">
    <div className="steps" aria-hidden="true">
      {Array.from({ length: count }, (_, i) =>
        <span key={i} className={i + 1 < number ? 'done' : i + 1 === number ? 'current' : ''} />
      )}
    </div>
    {state.mode === 'focus' ? `Session ${number} of ${count}` : number ? `After session ${number} of ${count}` : 'Break'}
  </div>;
}

function Fullscreen({ notify }: { notify: (text: string) => void }) {
  const [full, setFull] = useState(false);
  useEffect(() => {
    const update = () => setFull(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', update);
    return () => document.removeEventListener('fullscreenchange', update);
  }, []);
  if (!document.fullscreenEnabled) return null;
  const label = full ? 'Exit full screen' : 'Enter full screen';
  return <button className="tool" aria-label={label} title={label} onClick={async () => {
    try {
      if (full) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { notify('Full screen is unavailable in this browser.'); }
  }}>
    {full ? <Minimize size={20} /> : <Maximize size={20} />}
  </button>;
}

function Timer({ state, dispatch, error, clearError }: Props & {
  error: string | null; clearError: () => void;
}) {
  const [systemTheme, setSystemTheme] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  useEffect(() => {
    const preference = matchMedia('(prefers-color-scheme: dark)');
    const update = () => setSystemTheme(preference.matches ? 'dark' : 'light');
    preference.addEventListener('change', update);
    return () => preference.removeEventListener('change', update);
  }, []);
  const [panel, setPanel] = useState<Panel | null>(null);
  const [scene, setScene] = useState(() => Math.max(0, scenes.findIndex(s => s.id === localStorage.getItem('pomo-scene'))));
  const [notice, setNotice] = useState('');
  const running = state.status === 'running';
  const quiet = useQuietMode(running && !panel);
  const action = running ? 'Pause' : state.status === 'paused' ? 'Resume' : 'Start';
  const taskId = state.mode === 'focus' && state.status !== 'idle' ? state.sessionTask?.id : state.activeTaskId;
  const task = state.tasks.find(t => t.id === taskId && !t.completed);
  const close = () => setPanel(null);
  const clear = () => { clearError(); setNotice(''); };
  useCompletion(state, setNotice);

  function changeScene(step: number) {
    const next = (scene + scenes.length + step) % scenes.length;
    setScene(next);
    localStorage.setItem('pomo-scene', scenes[next].id);
  }
  function toggle() {
    if (!running && state.settings.sound) enableChime();
    void dispatch({ type: running ? 'pause' : 'start' });
  }

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(''), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    if (panel) return;
    function handleKey(event: KeyboardEvent) {
      if (event.repeat || event.metaKey || event.ctrlKey || event.altKey) return;
      if (event.key === '?') setPanel('Keyboard shortcuts');
      if (event.shiftKey && event.code === 'KeyR') {
        event.preventDefault();
        void dispatch({ type: 'reset' });
      }
      if (event.code === 'Space') {
        const target = event.target as HTMLElement;
        if (target.matches('button:focus-visible, input, a')) return;
        event.preventDefault();
        toggle();
      }
    }
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [panel, running, state.settings.sound, dispatch]);

  return <div className="workspace" data-quiet={quiet} data-theme={state.settings.theme === 'system' ? systemTheme : state.settings.theme}>
    <Landscape scene={scene} />
    <header className="top edge">
      <h1 className="wordmark" aria-label="Pomo">
        <svg viewBox="0 0 42 24" fill="currentColor" aria-hidden="true">
          <path d="M0 24 18 0l6 8-3 4-3-5L6 24zm10 0L27 2l15 22h-6L27 10 16 24zm10 0 7-9 6 9z"/>
        </svg>
        Pomo
      </h1>
      <nav aria-label="Main navigation">
        <button aria-label="Tasks" title="Tasks" onClick={() => setPanel('Tasks')}>
          <ListChecks size={21} /><span>Tasks</span>
        </button>
        <button aria-label="Activity" title="Activity" onClick={() => setPanel('Activity')}>
          <ChartNoAxesColumn size={21} /><span>Activity</span>
        </button>
        <button className="tool" aria-label="Settings" title="Settings" onClick={() => setPanel('Settings')}>
          <Settings2 size={21} />
        </button>
      </nav>
    </header>
    <main className="timer">
      <div className="modes" role="group" aria-label="Timer mode">
        {modes.map(([mode, label]) => <button key={mode} aria-pressed={state.mode === mode}
          onClick={() => void dispatch({ type: 'set-mode', mode })}>{label}</button>)}
      </div>
      <Clock state={state} />
      <div className="controls">
        <button className="round" aria-label="Reset timer" title="Reset timer" onClick={() => void dispatch({ type: 'reset' })}>
          <RotateCcw size={21} />
        </button>
        <button className="start" aria-label={action === 'Start' ? state.mode === 'focus' ? 'Start focus' : 'Start break' : action}
          onClick={toggle}>
          {running ? <Pause size={17} fill="currentColor" /> : <Play size={17} fill="currentColor" />}
          {action}
        </button>
        <button className="round" aria-label="Skip session" title="Skip session" onClick={() => void dispatch({ type: 'skip' })}>
          <SkipForward size={21} />
        </button>
      </div>
      <Cycle state={state} />
      {task && <button className="intention" title={task.title} onClick={() => setPanel('Tasks')}>
        <ListChecks size={17} /><span>{task.title}</span>
      </button>}
    </main>
    <footer className="bottom edge">
      <div className="scenes">
        <div className="scene-name" aria-live="polite" aria-atomic="true">
          <span>{scenes[scene].name}</span>
          <small>{scenes[scene].location}</small>
        </div>
        <div className="arrows">
          <button aria-label="Previous scene" title="Previous scene" onClick={() => changeScene(-1)}><ChevronLeft size={18} /></button>
          <button aria-label="Next scene" title="Next scene" onClick={() => changeScene(1)}><ChevronRight size={18} /></button>
        </div>
      </div>
      <div className="tools">
        <Soundscapes open={panel === 'Soundscapes'} onOpen={() => setPanel('Soundscapes')} close={close} />
        <Fullscreen notify={setNotice} />
      </div>
    </footer>
    {panel && panel !== 'Soundscapes' && <Sheet key={panel} title={panel} close={close}>
      {panel === 'Tasks' && <Tasks state={state} dispatch={dispatch} />}
      {panel === 'Activity' && <Activity state={state} dispatch={dispatch} />}
      {panel === 'Settings' && <Settings state={state} dispatch={dispatch} shortcuts={() => setPanel('Keyboard shortcuts')} />}
      {panel === 'Keyboard shortcuts' && <Shortcuts />}
    </Sheet>}
    {(notice || error) && <div className="toast" role={error ? 'alert' : 'status'}>
      {error || notice}<button onClick={clear} aria-label="Dismiss"><X size={16} /></button>
    </div>}
  </div>;
}

function App() {
  const { state, ...store } = useAppStore();
  if (!state) return store.error
    ? <main className="error"><p>Allow site storage in your browser to save and start a timer.</p>
        <button onClick={() => location.reload()}>Try again</button></main> : null;
  return <Timer state={state} {...store} />;
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
