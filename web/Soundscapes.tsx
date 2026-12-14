import { AudioLines, CloudRain, Pause, Play, Volume1, Volume2, VolumeX, Waves, Wind } from 'lucide-react';
import { useEffect, useState } from 'react';
import { SoundscapePlayer, type Soundscape } from '../src/lib/soundscapes';
import { Sheet } from './Sheet';

const tracks = [
  { id: 'wind', label: 'Mountain wind', Icon: Wind },
  { id: 'rain', label: 'Forest rain', Icon: CloudRain },
  { id: 'waves', label: 'Ocean waves', Icon: Waves },
] as const;

export function Soundscapes({ open, onOpen, close }: {
  open: boolean; onOpen: () => void; close: () => void;
}) {
  const [player] = useState(() => new SoundscapePlayer());
  const [track, setTrack] = useState<Soundscape | null>(null);
  const [volume, setVolume] = useState(() => Number(localStorage.getItem('pomo-volume') ?? 35));
  const [error, setError] = useState(false);
  useEffect(() => () => player.dispose(), [player]);

  function adjust(value: number) {
    setVolume(value);
    player.setVolume(value / 100);
    localStorage.setItem('pomo-volume', String(value));
  }

  function toggle(id: Soundscape) {
    setError(false);
    if (track === id) {
      player.stop();
      setTrack(null);
      return;
    }
    setTrack(id);
    void player.play(id, volume / 100).catch(() => {
      player.stop();
      setTrack(null);
      setError(true);
    });
  }

  return <>
    <button className="sound-trigger" aria-label="Soundscapes" onClick={onOpen} aria-haspopup="dialog">
      <AudioLines size={21} strokeWidth={1.8} />
      <span>{tracks.find(t => t.id === track)?.label ?? 'Soundscapes'}</span>
    </button>
    {open && <Sheet title="Soundscapes" close={close}>
      {tracks.map(({ id, label, Icon }) => (
        <button className="sound-option" aria-pressed={track === id} key={id} onClick={() => toggle(id)}>
          <Icon size={22} />{label}
          {track === id ? <Pause size={15} fill="currentColor" /> : <Play size={15} />}
        </button>
      ))}
      <label className="volume">
        {volume ? <Volume1 size={19} /> : <VolumeX size={19} />}
        <input type="range" aria-label="Volume" value={volume} onChange={e => adjust(e.target.valueAsNumber)} />
        <Volume2 size={19} />
      </label>
      {error && <p role="alert">Audio couldn’t start. Check your browser’s sound settings.</p>}
    </Sheet>}
  </>;
}
