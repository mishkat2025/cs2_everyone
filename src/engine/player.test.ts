// The engine contract tests (docs/spec/R8-oracles.md), for the player every simulation runs on.

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SPEEDS, createPlayer, isAnyPlaying, subscribePlaying, type PlayerCore, type PlayerState } from './player';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  // A player left playing would still count as "something is playing" in the next test.
  for (const player of made.splice(0)) player.dispose();
  vi.useRealTimers();
});

const made: PlayerCore[] = [];
function newPlayer() {
  const player = createPlayer();
  made.push(player);
  return player;
}

/** A player with `total` steps loaded, and a list of every step it has moved to since. */
function loaded(total: number) {
  const player = newPlayer();
  player.load(total);
  const shown: number[] = [];
  let last = player.getState().step;
  player.subscribe(() => {
    const { step } = player.getState();
    if (step !== last) shown.push((last = step));
  });
  return { player, shown };
}

const only = (state: PlayerState) => ({ step: state.step, playing: state.playing, status: state.status });

describe('the player contract', () => {
  it('1. reset returns exactly the starting state', () => {
    const { player } = loaded(10);
    const start = player.getState();
    player.goTo(7);
    player.play();
    vi.advanceTimersByTime(1000);
    player.reset();
    expect(player.getState()).toEqual(start);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('2. next k times then previous k times returns the same state', () => {
    const { player } = loaded(10);
    player.goTo(2);
    const before = player.getState();
    for (let i = 0; i < 5; i++) player.next();
    expect(player.getState().step).toBe(7);
    for (let i = 0; i < 5; i++) player.previous();
    expect(player.getState()).toEqual(before);
  });

  it('3. seeking to n equals n presses of next', () => {
    for (let n = 0; n <= 10; n++) {
      const a = loaded(10).player;
      const b = loaded(10).player;
      a.goTo(n);
      for (let i = 0; i < n; i++) b.next();
      expect(a.getState()).toEqual(b.getState());
    }
  });

  it('4. speed changes the time between steps and nothing else', () => {
    for (const speed of SPEEDS) {
      const { player, shown } = loaded(6);
      player.setSpeed(speed);
      player.play();
      vi.advanceTimersByTime(1000 / speed - 1);
      expect(player.getState().step).toBe(0);
      vi.advanceTimersByTime(1);
      expect(player.getState().step).toBe(1);
      vi.advanceTimersByTime(60_000);
      // Every step is shown once and in order, whatever the speed.
      expect(shown).toEqual([1, 2, 3, 4, 5, 6]);
      expect(player.getState()).toMatchObject({ step: 6, total: 6, playing: false, status: 'done', speed });
    }
  });

  it('4b. changing speed while playing keeps the place', () => {
    const { player, shown } = loaded(8);
    player.play();
    vi.advanceTimersByTime(2000);
    player.setSpeed(4);
    expect(player.getState()).toMatchObject({ step: 2, playing: true });
    vi.advanceTimersByTime(500);
    expect(player.getState().step).toBe(4);
    player.setSpeed(0);
    player.setSpeed(Number.NaN);
    expect(player.getState().speed).toBe(4);
    vi.advanceTimersByTime(60_000);
    expect(shown).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
  });

  it('5. rapid next, previous, play and pause never skip or repeat a step', () => {
    const { player, shown } = loaded(50);
    // A fixed, made-up sequence of presses with time passing in between.
    let seed = 12345;
    const random = () => (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;
    for (let i = 0; i < 2000; i++) {
      const before = player.getState().step;
      const pick = Math.floor(random() * 7);
      if (pick === 0) player.next();
      else if (pick === 1) player.previous();
      else if (pick === 2) player.play();
      else if (pick === 3) player.pause();
      else if (pick === 4) player.toggle();
      else if (pick === 5) player.setSpeed(SPEEDS[Math.floor(random() * SPEEDS.length)]);
      else vi.advanceTimersByTime(Math.floor(random() * 300));
      const { step, total, playing } = player.getState();
      expect(step).toBeGreaterThanOrEqual(0);
      expect(step).toBeLessThanOrEqual(total);
      // Starting again from the end is the one jump there is: toggle at the last step goes to the start.
      const restarted = pick === 4 && before === total && step === 0;
      if (pick !== 6 && !restarted) expect(Math.abs(step - before)).toBeLessThanOrEqual(1);
      // There is one timer while playing and none otherwise.
      expect(vi.getTimerCount()).toBe(playing ? 1 : 0);
    }
    // Between any two steps shown in a row, the player moved by exactly one (or went back to the start).
    for (let i = 1; i < shown.length; i++) {
      const jump = Math.abs(shown[i] - shown[i - 1]);
      expect(jump === 1 || shown[i] === 0).toBe(true);
    }
  });

  it('5b. stepping, seeking and resetting during play stop the timer first', () => {
    for (const act of ['next', 'previous', 'goTo', 'reset'] as const) {
      const { player } = loaded(10);
      player.goTo(4);
      player.play();
      vi.advanceTimersByTime(999);
      if (act === 'goTo') player.goTo(8);
      else player[act]();
      const after = player.getState();
      expect(after.playing).toBe(false);
      expect(after.step).toBe({ next: 5, previous: 3, goTo: 8, reset: 0 }[act]);
      vi.advanceTimersByTime(60_000);
      expect(player.getState()).toEqual(after);
    }
  });

  it('7. dispose leaves no timer and no listener', () => {
    const { player, shown } = loaded(10);
    player.play();
    vi.advanceTimersByTime(1000);
    expect(vi.getTimerCount()).toBe(1);
    player.dispose();
    expect(vi.getTimerCount()).toBe(0);
    expect(isAnyPlaying()).toBe(false);
    const seen = [...shown];
    player.next();
    vi.advanceTimersByTime(60_000);
    expect(shown).toEqual(seen);
  });
});

describe('the player', () => {
  it('names its state', () => {
    const player = newPlayer();
    expect(player.getState().status).toBe('idle');
    player.play();
    expect(only(player.getState())).toEqual({ step: 0, playing: false, status: 'idle' });
    player.load(3);
    expect(player.getState().status).toBe('ready');
    player.play();
    expect(player.getState().status).toBe('playing');
    vi.advanceTimersByTime(1000);
    player.pause();
    expect(only(player.getState())).toEqual({ step: 1, playing: false, status: 'paused' });
    player.goTo(3);
    expect(player.getState().status).toBe('done');
  });

  it('stops by itself on the last step, and play at the end starts again', () => {
    const { player, shown } = loaded(3);
    player.play();
    vi.advanceTimersByTime(3000);
    expect(only(player.getState())).toEqual({ step: 3, playing: false, status: 'done' });
    expect(vi.getTimerCount()).toBe(0);
    player.play();
    expect(player.getState().playing).toBe(false);
    player.toggle();
    expect(only(player.getState())).toEqual({ step: 0, playing: true, status: 'playing' });
    vi.advanceTimersByTime(3000);
    expect(shown).toEqual([1, 2, 3, 0, 1, 2, 3]);
  });

  it('keeps the step inside the steps there are', () => {
    const { player } = loaded(5);
    player.goTo(99);
    expect(player.getState().step).toBe(5);
    player.next();
    expect(player.getState().step).toBe(5);
    player.goTo(-3);
    expect(player.getState().step).toBe(0);
    player.previous();
    expect(player.getState().step).toBe(0);
    player.goTo(2.9);
    expect(player.getState().step).toBe(2);
    player.goTo(Number.NaN);
    expect(player.getState().step).toBe(0);
  });

  it('new steps start again from the beginning; fewer of the same steps keep the place', () => {
    const { player } = loaded(10);
    player.goTo(6);
    player.play();
    player.load(4);
    expect(player.getState()).toMatchObject({ step: 0, total: 4, playing: false, status: 'ready' });
    expect(vi.getTimerCount()).toBe(0);
    player.goTo(3);
    player.setTotal(8);
    expect(player.getState()).toMatchObject({ step: 3, total: 8 });
    player.setTotal(2);
    expect(player.getState()).toMatchObject({ step: 2, total: 2, status: 'done' });
  });

  it('tells its listeners only when something changed', () => {
    const player = newPlayer();
    player.load(3);
    let calls = 0;
    const stop = player.subscribe(() => calls++);
    player.previous();
    player.pause();
    player.goTo(0);
    player.setSpeed(1);
    expect(calls).toBe(0);
    player.next();
    expect(calls).toBe(1);
    stop();
    player.next();
    expect(calls).toBe(1);
  });

  it('says whether anything is playing, across players', () => {
    const a = loaded(5).player;
    const b = loaded(5).player;
    const heard: boolean[] = [];
    const stop = subscribePlaying(() => heard.push(isAnyPlaying()));
    a.play();
    b.play();
    a.pause();
    expect(isAnyPlaying()).toBe(true);
    vi.advanceTimersByTime(5000);
    expect(isAnyPlaying()).toBe(false);
    expect(heard).toEqual([true, false]);
    stop();
    a.dispose();
    b.dispose();
  });
});
