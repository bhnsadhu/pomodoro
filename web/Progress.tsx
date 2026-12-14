import { useMemo, useState } from 'react';
import { Check, ChevronRight, Circle, CircleCheck, Pencil, Plus, Trash2, X } from 'lucide-react';
import { dateKey, weekStats, type Action, type AppState, type Task } from '../src/lib/model';
import './progress.css';

type Props = { state: AppState; dispatch: (action: Action) => Promise<void> };

function TaskRow({ task, selected, dispatch }: {
  task: Task;
  selected: boolean;
  dispatch: Props['dispatch'];
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const { id, title, completed } = task;

  if (draft !== null) {
    return (
      <li>
        <form className="task-line" onSubmit={event => {
          event.preventDefault();
          if (!draft.trim()) return;
          void dispatch({ type: 'rename-task', id, title: draft });
          setDraft(null);
        }}>
          <input autoFocus aria-label="Edit task" maxLength={120} value={draft}
            onChange={event => setDraft(event.target.value)}
            onKeyDown={event => {
              if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                event.preventDefault();
                event.stopPropagation();
                setDraft(null);
              }
            }} />
          <button type="button" className="task-icon" aria-label="Cancel edit" onClick={() => setDraft(null)}>
            <X size={18} />
          </button>
          <button className="task-icon" aria-label="Save task" disabled={!draft.trim()}>
            <Check size={18} />
          </button>
        </form>
      </li>
    );
  }

  return (
    <li className="task-line">
      <button className="task-icon" aria-label={`${completed ? 'Uncomplete' : 'Complete'} ${title}`}
        onClick={() => void dispatch({ type: 'toggle-task', id })}>
        {completed ? <CircleCheck size={20} /> : <Circle size={20} />}
      </button>
      {completed ? <del>{title}</del> : (
        <button className="task-name" aria-pressed={selected} aria-label={title}
          onClick={() => void dispatch({ type: 'select-task', id: selected ? null : id })}>
          <span>{title}</span>
          {selected && <small>In focus</small>}
        </button>
      )}
      <button className="task-icon" aria-label={`Edit ${title}`} onClick={() => setDraft(title)}>
        <Pencil size={16} />
      </button>
      <button className="task-icon task-delete" aria-label={`Delete ${title}`}
        onClick={() => void dispatch({ type: 'delete-task', id })}>
        <Trash2 size={16} />
      </button>
    </li>
  );
}

export function Tasks({ state, dispatch }: Props) {
  const [title, setTitle] = useState('');
  const [expanded, setExpanded] = useState(false);
  const open = state.tasks.filter(task => !task.completed);
  const done = state.tasks.filter(task => task.completed);
  const full = state.tasks.length >= 100;
  const selected = state.mode === 'focus' && state.status !== 'idle'
    ? state.sessionTask?.id : state.activeTaskId;

  return (
    <div className="task-sheet">
      <form className="task-entry" onSubmit={event => {
        event.preventDefault();
        if (!title.trim() || full) return;
        void dispatch({ type: 'add-task', title });
        setTitle('');
      }}>
        <input aria-label="Add a task" placeholder="Add a task" maxLength={120} value={title}
          disabled={full} onChange={event => setTitle(event.target.value)} />
        <button className="task-icon" aria-label="Add task" disabled={full || !title.trim()}>
          <Plus size={20} />
        </button>
      </form>
      <p className="task-hint">
        {full ? 'Remove a task to make room for another.'
          : open.length ? 'Select a task to focus on it.'
          : done.length ? 'All tasks complete.' : 'Track your focus time by task.'}
      </p>
      {open.length > 0 && (
        <ul aria-label="Open tasks">
          {open.map(task => (
            <TaskRow key={task.id} task={task} selected={task.id === selected} dispatch={dispatch} />
          ))}
        </ul>
      )}
      {done.length > 0 && (
        <>
          <button className="tasks-done" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
            <ChevronRight size={16} /> {done.length} completed
          </button>
          {expanded && (
            <>
              <ul aria-label="Completed tasks">
                {done.map(task => (
                  <TaskRow key={task.id} task={task} selected={false} dispatch={dispatch} />
                ))}
              </ul>
              <button className="tasks-clear" onClick={() => {
                void dispatch({ type: 'clear-completed' });
                setExpanded(false);
              }}>
                Clear completed tasks
              </button>
            </>
          )}
        </>
      )}
    </div>
  );
}

const completedAt = new Intl.DateTimeFormat(undefined, {
  month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

function duration(minutes: number) {
  if (minutes < 60) return `${minutes} min`;
  return `${Math.floor(minutes / 60)}h${minutes % 60 ? ` ${minutes % 60}m` : ''}`;
}

export function Activity({ state }: Props) {
  const day = dateKey(Date.now());
  const week = useMemo(() => weekStats(state), [state, day]);
  const today = week[6];
  const goal = state.settings.dailyGoal;
  const total = week.reduce((sum, item) => sum + item.minutes, 0);
  const max = Math.max(1, ...week.map(item => item.minutes));
  const recent = useMemo(() => [...state.sessions]
    .sort((a, b) => b.completedAt - a.completedAt).slice(0, 30), [state.sessions]);

  return (
    <div className="activity-sheet">
      <h3>Focus today</h3>
      <div className="activity-pair">
        <strong>{duration(today.minutes)}</strong>
        <span>{today.sessions} / {goal} {goal === 1 ? 'session' : 'sessions'}</span>
      </div>
      <div className="activity-goal" role="progressbar" aria-label="Daily goal"
        aria-valuenow={Math.min(goal, today.sessions)} aria-valuemax={goal}
        aria-valuetext={`${today.sessions} of ${goal} focus sessions`}>
        {Array.from({ length: goal }, (_, i) => <span key={i} data-met={i < today.sessions} />)}
      </div>

      <div className="activity-pair">
        <h3>Last 7 days</h3>
        <span>{duration(total)}</span>
      </div>
      <div className="activity-week" role="img"
        aria-label={week.map(item => `${item.label}: ${item.minutes} minutes`).join(', ')}>
        {week.map(item => (
          <div className="activity-day" key={item.date} data-today={item === today}>
            <span>{item.label}</span>
            <div><span style={{ width: `${100 * item.minutes / max}%` }} /></div>
            <span>{duration(item.minutes)}</span>
          </div>
        ))}
      </div>

      <h3>Recent sessions</h3>
      {recent.length === 0 ? (
        <p>Completed focus sessions will appear here.</p>
      ) : (
        <ul>
          {recent.map(session => (
            <li key={session.id} className="history-row">
              <div>
                <span>{session.taskTitle || 'Focus session'}</span>
                <time dateTime={new Date(session.completedAt).toISOString()}>
                  {completedAt.format(session.completedAt)}
                </time>
              </div>
              <span>{duration(Math.round(session.durationMs / 60_000))}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
