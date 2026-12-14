import { useEffect, useState, useSyncExternalStore } from 'react';
import { SPEEDS, createPlayer, statusOf } from '../engine/player';

/**
 * Keeps track of how far through the steps we are, and plays them on a timer.
 *
 * `step` counts the steps that have been completed: 0 means nothing has
 * happened yet, and `total` means the whole message is done.
 * `resetKey` is any value that changes when the steps change (the trace);
 * the player goes back to the start whenever it does.
 *
 * The work is done by the player in src/engine/player.ts. This hook gives a page its own player and keeps the
 * page drawn in step with it.
 */
export function usePlayer(total: number, resetKey: unknown) {
  // The player knows the number of steps from the first drawing on, so the page is not drawn twice when it opens.
  const [core] = useState(() => {
    const player = createPlayer();
    player.load(total);
    return player;
  });
  const state = useSyncExternalStore(core.subscribe, core.getState, core.getState);

  // New message or key: start again from the beginning.
  useEffect(() => {
    core.load(total);
    // Only a new resetKey starts again. A change of total alone is handled below.
  }, [core, resetKey]);

  // The same steps, but more or fewer of them: keep the place.
  useEffect(() => core.setTotal(total), [core, total]);

  // The page is closed: stop the timer.
  useEffect(() => () => core.pause(), [core]);

  // Until the effects above have run, the player may still hold the old steps' count.
  const step = Math.min(state.step, total);
  const playing = state.playing && state.step < total;
  return {
    step,
    total,
    playing,
    speed: state.speed,
    status: statusOf(step, total, playing),
    setSpeed: core.setSpeed,
    goTo: core.goTo,
    next: core.next,
    previous: core.previous,
    toggle: core.toggle,
    reset: core.reset,
    /** One speed slower (-1) or faster (1), within the speeds on offer. */
    changeSpeed: (direction: -1 | 1) => {
      const at = SPEEDS.indexOf(core.getState().speed);
      core.setSpeed(SPEEDS[Math.max(0, Math.min((at < 0 ? SPEEDS.indexOf(1) : at) + direction, SPEEDS.length - 1))]);
    },
  };
}

export type Player = ReturnType<typeof usePlayer>;

/** Keyboard shortcuts for a player: arrow keys to step, space to play or pause, minus and plus for the speed. */
export function usePlayerKeys(player: Player, enabled = true) {
  useEffect(() => {
    if (!enabled) return;
    const onKeyDown = (event: KeyboardEvent) => {
      // Leave the keys alone while the user is typing or using a control.
      if ((event.target as HTMLElement).closest('input, textarea, select, button, summary')) return;
      if (event.key === '-' && !event.ctrlKey && !event.metaKey && !event.altKey) player.changeSpeed(-1);
      else if ((event.key === '+' || event.key === '=') && !event.ctrlKey && !event.metaKey && !event.altKey) player.changeSpeed(1);
      else if (event.key === 'ArrowRight') player.next();
      else if (event.key === 'ArrowLeft') player.previous();
      else if (event.key === ' ') {
        event.preventDefault();
        player.toggle();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });
}
