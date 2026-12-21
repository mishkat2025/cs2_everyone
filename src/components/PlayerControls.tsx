import type { KeyboardEvent } from 'react';
import { SPEEDS } from '../engine/player';
import type { Player } from '../hooks/usePlayer';
import { EndIcon, NextIcon, PauseIcon, PlayIcon, PrevIcon, RestartIcon } from './Icons';
import { Button } from './ui';

// On a touch screen every control is at least 44 pixels, so a finger can hit it. With a mouse they stay compact.
const touch = 'pointer-coarse:h-11 pointer-coarse:min-w-11';

/** Play, pause, step and scrub through the steps. */
export function PlayerControls({ player }: { player: Player }) {
  const { step, total, playing } = player;
  const empty = total === 0;

  // With the focus on one of the buttons: Home goes back to the start, the arrow keys step, minus and plus change
  // the speed.
  // (Away from the controls, the arrow keys and space work anywhere on the page: see usePlayerKeys.)
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    // The slider and the speed list use these keys themselves.
    if ((event.target as HTMLElement).closest('input, select')) return;
    if (event.key === 'Home') {
      event.preventDefault();
      player.reset();
    } else if (event.key === 'ArrowRight') {
      // The page-wide arrow keys skip buttons, so they are handled here for these ones, for this player only.
      event.preventDefault();
      player.next();
    } else if (event.key === 'ArrowLeft') {
      event.preventDefault();
      player.previous();
    } else if (event.key === '-') player.changeSpeed(-1);
    else if (event.key === '+' || event.key === '=') player.changeSpeed(1);
  };

  return (
    <div role="group" aria-label="Playback" onKeyDown={onKeyDown} className="flex flex-wrap items-center gap-x-3 gap-y-2">
      <div className="flex flex-wrap items-center gap-1.5">
        <Button className={touch} label="Back to the start (Home)" onClick={player.reset} disabled={empty || step === 0}>
          <RestartIcon />
        </Button>
        <Button className={touch} label="Previous step (left arrow)" onClick={player.previous} disabled={empty || step === 0}>
          <PrevIcon />
        </Button>
        <Button className={touch} primary label={playing ? 'Pause (space)' : 'Play (space)'} onClick={player.toggle} disabled={empty}>
          {playing ? <PauseIcon /> : <PlayIcon />}
          <span className="w-10 text-left">{playing ? 'Pause' : 'Play'}</span>
        </Button>
        <Button className={touch} label="Next step (right arrow)" onClick={player.next} disabled={empty || step === total}>
          <NextIcon />
        </Button>
        <Button className={touch} label="Skip to the end" onClick={() => player.goTo(total)} disabled={empty || step === total}>
          <EndIcon />
        </Button>
      </div>

      <input
        type="range"
        aria-label="Step"
        min={0}
        max={total}
        value={step}
        disabled={empty}
        onChange={(event) => player.goTo(Number(event.target.value))}
        className="h-9 min-w-32 flex-1 accent-(--accent) pointer-coarse:h-11"
      />

      <span className="min-w-28 font-mono text-sm whitespace-nowrap text-ink-2 tabular-nums">
        Step {step} of {total}
      </span>

      <label className="flex items-center gap-2 text-sm text-ink-2">
        Speed
        <select
          title="Speed (minus and plus)"
          value={player.speed}
          onChange={(event) => player.setSpeed(Number(event.target.value))}
          className="h-9 rounded-lg border border-line-strong bg-sunken px-2 font-mono text-sm text-ink pointer-coarse:h-11"
        >
          {SPEEDS.map((speed) => (
            <option key={speed} value={speed}>
              {speed}×
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
