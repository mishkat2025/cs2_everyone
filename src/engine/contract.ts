// The trace contract as one reusable check, for any topic's test file (docs/spec/R1-engine.md, R8).
//
// Only tests import this file. It checks that a topic's trace says the same as the topic's own steps and that
// it behaves on the player: one trace step per simulation step, in order; a readable sentence on every step;
// counters that never go down and end as the result; and reset, next, previous and seek all agreeing.

import { expect } from 'vitest';
import { createPlayer } from './player';
import { stateAt, type Trace } from './trace';

/** A short fingerprint of any value: it changes if anything inside the value changes. */
export function fingerprint(value: unknown) {
  let hash = 0x811c9dc5;
  for (const ch of JSON.stringify(value)) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

/**
 * Checks a trace against the simulation it wraps.
 * `pictures` is what each of the simulation's own steps shows, in the same shape as `change`.
 */
export function expectTraceContract(trace: Trace<unknown, unknown, unknown>, id: string, pictures: unknown[]) {
  expect(trace.id).toBe(id);
  expect(trace.version).toBe(1);
  expect(trace.steps.length).toBeGreaterThan(0);

  // One trace step for each step of the simulation, unchanged and in order.
  expect(trace.steps.map((step) => step.index)).toEqual(pictures.map((_, i) => i + 1));
  trace.steps.forEach((step, i) => expect(step.change).toEqual(pictures[i]));

  // Every step has a sentence to read out.
  for (const step of trace.steps) {
    expect(step.a11y.trim().length).toBeGreaterThan(10);
    expect(step.a11y).toMatch(/[.!?)]$/);
    expect(step.a11y).not.toMatch(/undefined|NaN|\[object/);
    expect(step.explain.what.length).toBeGreaterThan(0);
  }
  expect(trace.result.summary.trim().length).toBeGreaterThan(0);
  expect(trace.result.summary).not.toMatch(/undefined|NaN|\[object/);

  // Counters never go down, and the last ones are the result.
  let before: Record<string, number> = {};
  for (const step of trace.steps) {
    for (const [name, value] of Object.entries(step.counters)) expect(value, name).toBeGreaterThanOrEqual(before[name] ?? 0);
    before = step.counters;
  }
  expect(trace.steps.at(-1)!.counters).toEqual(trace.result.stats);

  // Played on the player: reset, next, previous and seek all show the same pictures.
  const player = createPlayer();
  player.load(trace.steps.length);
  const picture = () => stateAt(trace, player.getState().step);
  expect(picture()).toBe(trace.initial);
  const total = trace.steps.length;
  // Long traces are checked at a spread of places rather than every one, to keep the test quick.
  const places = total <= 40 ? [...Array(total + 1).keys()] : [0, 1, 2, Math.floor(total / 3), Math.floor(total / 2), total - 1, total];
  for (const n of places) {
    player.goTo(n);
    const sought = picture();
    player.reset();
    for (let i = 0; i < n; i++) player.next();
    expect(picture()).toBe(sought);
    for (let i = 0; i < n; i++) player.previous();
    expect(picture()).toBe(trace.initial);
  }
  player.dispose();
}
