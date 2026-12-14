// The simulation player: which step is showing, and the timer that plays the steps.
//
// This file knows nothing about React or the page, so it can be tested on its own (player.test.ts).
// Pages reach it through the usePlayer hook (src/hooks/usePlayer.ts).
//
// The rules it keeps (docs/spec/R1-engine.md):
//   - `step` is the one source of truth. Playing is only a timer that adds one to it.
//   - There is one timer at most. Stepping, seeking and resetting stop it first, so a step can never be
//     skipped or shown twice.
//   - Speed changes the time between steps and nothing else.

/** The speeds offered to the visitor, slowest first. */
export const SPEEDS = [0.5, 1, 2, 4, 8];

/**
 * idle: there are no steps to play. ready: at the start. playing: the timer is running.
 * paused: stopped somewhere in the middle. done: stopped on the last step.
 */
export type PlayerStatus = 'idle' | 'ready' | 'playing' | 'paused' | 'done';

export interface PlayerState {
  /** How many steps have been completed: 0 means nothing has happened yet, `total` means all of them. */
  step: number;
  total: number;
  playing: boolean;
  /** 1 is one step a second, 2 is twice as fast. */
  speed: number;
  status: PlayerStatus;
}

export interface PlayerCore {
  getState(): PlayerState;
  /** Calls `listener` after every change. Returns a function that stops the calls. */
  subscribe(listener: () => void): () => void;
  /** New steps: go back to the start and stop. */
  load(total: number): void;
  /** The number of steps changed but they are the same steps: keep the place, as far as it still exists. */
  setTotal(total: number): void;
  play(): void;
  pause(): void;
  /** Play or pause. Pressing play at the end starts again from the beginning. */
  toggle(): void;
  next(): void;
  previous(): void;
  goTo(step: number): void;
  /** Back to the start, stopped. */
  reset(): void;
  setSpeed(speed: number): void;
  /** Stops the timer and forgets every listener. */
  dispose(): void;
}

export const statusOf = (step: number, total: number, playing: boolean): PlayerStatus =>
  total === 0 ? 'idle' : playing ? 'playing' : step === 0 ? 'ready' : step >= total ? 'done' : 'paused';

const wholeStep = (value: number, total: number) => Math.max(0, Math.min(Number.isFinite(value) ? Math.trunc(value) : 0, total));

export function createPlayer(): PlayerCore {
  let state: PlayerState = { step: 0, total: 0, playing: false, speed: 1, status: 'idle' };
  let timer: ReturnType<typeof setInterval> | undefined;
  const listeners = new Set<() => void>();

  /** The only place the state changes. Starts and stops the timer to match it. */
  const change = (next: Partial<Pick<PlayerState, 'step' | 'total' | 'playing' | 'speed'>>) => {
    const total = next.total ?? state.total;
    const step = Math.min(next.step ?? state.step, total);
    const speed = next.speed ?? state.speed;
    // There is nothing to play once the last step is showing.
    const playing = (next.playing ?? state.playing) && step < total;
    if (step === state.step && total === state.total && playing === state.playing && speed === state.speed) return;

    const restart = playing !== state.playing || speed !== state.speed;
    state = { step, total, playing, speed, status: statusOf(step, total, playing) };
    if (restart) {
      if (timer !== undefined) clearInterval(timer);
      timer = playing ? setInterval(tick, 1000 / speed) : undefined;
      setPlaying(core, playing);
    }
    for (const listener of [...listeners]) listener();
  };

  const tick = () => change({ step: state.step + 1 });

  const core: PlayerCore = {
    getState: () => state,
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    load: (total) => change({ total: wholeStep(total, Infinity), step: 0, playing: false }),
    setTotal: (total) => change({ total: wholeStep(total, Infinity) }),
    play: () => change({ playing: true }),
    pause: () => change({ playing: false }),
    toggle() {
      if (state.playing) change({ playing: false });
      else change({ step: state.step >= state.total ? 0 : state.step, playing: true });
    },
    next: () => change({ step: state.step + 1, playing: false }),
    previous: () => change({ step: Math.max(state.step - 1, 0), playing: false }),
    goTo: (step) => change({ step: wholeStep(step, state.total), playing: false }),
    reset: () => change({ step: 0, playing: false }),
    setSpeed(speed) {
      if (Number.isFinite(speed) && speed > 0) change({ speed });
    },
    dispose() {
      change({ playing: false });
      listeners.clear();
    },
  };
  return core;
}

// ---------- Is anything playing? ----------
//
// The step explanation is read out by screen readers when it changes. While a simulation plays by itself that
// would be a stream of interruptions, so the explanation (StepNote in components/ui.tsx) asks here and stays
// quiet until the playing stops.

const playingNow = new Set<PlayerCore>();
const playingListeners = new Set<() => void>();

function setPlaying(core: PlayerCore, playing: boolean) {
  const before = playingNow.size > 0;
  if (playing) playingNow.add(core);
  else playingNow.delete(core);
  if (before !== playingNow.size > 0) for (const listener of [...playingListeners]) listener();
}

export const isAnyPlaying = () => playingNow.size > 0;

export function subscribePlaying(listener: () => void) {
  playingListeners.add(listener);
  return () => {
    playingListeners.delete(listener);
  };
}
