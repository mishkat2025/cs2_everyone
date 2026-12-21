// Trace adapters of the greedy pack: each trace says the same as the page's own steps (the shared contract), its
// result is the generator's own answer, its counters never go down, and the answers are checked against
// reference code written here, independent of the pack's own helpers (sorted-merge Huffman cost, brute force
// over subsets and schedules, greedy by ratio, Andrew's monotone chain, and every pair for the closest pair).

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { expectTraceContract } from '../../engine/contract';
import type { Trace } from '../../engine/trace';
import { makeActivities, runActivity, type Activity } from './activity';
import { checkClosest, runBrute, runDivide, type CPoint } from './closest';
import { nameItems, runFractional, type Item } from './fractional';
import { checkMessage, runHuffman } from './huffman';
import { checkPoints, runHull, type Pt } from './hull';
import { nameJobs, runJobs, type Job } from './jobs';
import { topics } from './index';
import { PRESETS as activityPresets } from './ActivityPage';
import { PRESETS as closestPresets } from './ClosestPage';
import { PRESETS as fractionalPresets } from './FractionalPage';
import { PRESETS as huffmanPresets } from './HuffmanPage';
import { PRESETS as hullPresets } from './HullPage';
import { PRESETS as jobsPresets } from './JobsPage';
import { parseNumbers, parsePairs, parsePoints, parseWhole } from './parse';
import { activityTrace, closestTrace, fractionalTrace, huffmanTrace, hullTrace, jobsTrace } from './trace';

/** A small seeded random number generator (mulberry32), so a failing case can be repeated. */
function seeded(seed: number) {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Counters are running totals: no counter ever goes down from one step to the next. */
function expectCountersNeverDown(trace: Trace<unknown, unknown, unknown>) {
  let before: Record<string, number> = {};
  for (const step of trace.steps) {
    for (const [name, value] of Object.entries(step.counters)) expect(value, `${name} at step ${step.index}`).toBeGreaterThanOrEqual(before[name] ?? 0);
    expect(Object.keys(step.counters).sort()).toEqual(Object.keys(trace.steps[0].counters).sort());
    before = step.counters;
  }
  expect(trace.result.stats).toEqual(before);
}

// The page inputs, read the way the pages read them.
const activitiesOf = (text: string) => makeActivities(parsePairs(text, 'activities', { min: 0, max: 24, most: 12, separator: '-', example: '1-4' }).value!).activities!;
const itemsOf = (p: { weights: string; values: string; capacity: string }) => ({
  items: nameItems(parseNumbers(p.weights, 'weights', { min: 1, max: 40, most: 8 }).value!, parseNumbers(p.values, 'values', { min: 1, max: 200, most: 8 }).value!),
  capacity: parseWhole(p.capacity, 'capacity', 1, 80).value!,
});
const jobsOf = (p: { deadlines: string; profits: string }) =>
  nameJobs(parseNumbers(p.deadlines, 'deadlines', { min: 1, max: 8, most: 10 }).value!, parseNumbers(p.profits, 'profits', { min: 1, max: 200, most: 10 }).value!);
const pointsOf = (text: string, size = 100) => parsePoints(text, { size, most: 20, least: 0 }).value!;

// ---------------------------------------------------------------- Huffman coding

/** The optimal total length of a prefix code for these counts, by merging the two smallest counts again and again. */
function huffmanCost(counts: number[]): number {
  const pool = [...counts];
  let cost = 0;
  while (pool.length > 1) {
    pool.sort((a, b) => a - b);
    const merged = pool.shift()! + pool.shift()!;
    cost += merged;
    pool.push(merged);
  }
  return cost;
}

/** Decodes by reading bits until they spell exactly one code: only correct if no code starts another. */
function decodeBits(bits: string, table: Map<string, string>): string {
  let out = '';
  let word = '';
  for (const bit of bits) {
    word += bit;
    const letter = table.get(word);
    if (letter !== undefined) {
      out += letter;
      word = '';
    }
  }
  expect(word).toBe('');
  return out;
}

function checkHuffman(message: string) {
  const run = runHuffman(message);
  const letters = [...message];
  const counts = new Map<string, number>();
  for (const letter of letters) counts.set(letter, (counts.get(letter) ?? 0) + 1);
  const codeOf = new Map(run.symbols.map((symbol, i) => [symbol, run.codes[i]]));
  // Prefix-free: no code is the start of another.
  for (const a of run.codes) for (const b of run.codes) if (a !== b) expect(b.startsWith(a), `${a} starts ${b}`).toBe(false);
  // Encoding is each letter's code in turn, and decoding gives the message back.
  expect(run.bits).toBe(letters.map((letter) => codeOf.get(letter)).join(''));
  expect(decodeBits(run.bits, new Map(run.symbols.map((symbol, i) => [run.codes[i], symbol])))).toBe(message);
  // The total length is the optimum (one bit a letter when there is only one kind of letter, the page's rule).
  expect(run.bits.length).toBe(counts.size === 1 ? letters.length : huffmanCost([...counts.values()]));
  return run;
}

describe('huffman-coding trace', () => {
  it.each([
    ['default', huffmanPresets[0].message],
    ['with spaces', 'she sells sea shells'],
    ['one letter', 'aaaa'],
  ])('keeps the contract: %s', (_, message) => {
    const run = runHuffman(message);
    expectTraceContract(huffmanTrace(run), 'huffman-coding', run.steps);
  });

  it('every preset: prefix-free, decodes back, and the total length equals the sorted-merge optimum', () => {
    for (const preset of huffmanPresets) checkHuffman(preset.message);
    // abracadabra: a 5, b 2, r 2, c 1, d 1 has optimum cost 23.
    expect(runHuffman('abracadabra').bits.length).toBe(23);
  });

  it('random messages: prefix-free, decodes back, and the total length equals the optimum', () => {
    const random = seeded(52);
    for (let round = 0; round < 200; round++) {
      const kinds = 1 + Math.floor(random() * 8);
      const length = 1 + Math.floor(random() * 32);
      const message = Array.from({ length }, () => 'abcdefgh '[Math.floor(random() * kinds)]).join('');
      expect(checkMessage(message)).toBeUndefined();
      expectCountersNeverDown(huffmanTrace(checkHuffman(message)));
    }
  });

  it("the result is the generator's own answer", () => {
    for (const preset of huffmanPresets) {
      const run = runHuffman(preset.message);
      const trace = huffmanTrace(run);
      expect(trace.steps.at(-1)!.change.kind).toBe('decode');
      expect(trace.steps.at(-1)!.change.decoded).toBe([...run.message].length);
      expect(trace.result.summary).toContain(`takes ${run.bits.length} bits`);
      for (const code of run.codes) expect(trace.result.summary).toContain(` ${code}`);
      expect(trace.result.stats).toEqual({ lettersCounted: run.symbols.length, joins: run.symbols.length - 1, codesRead: run.symbols.length, lettersDecoded: [...run.message].length });
    }
  });

  it('empty and oversized messages give a message instead of steps', () => {
    expect(checkMessage('')).toMatch(/Type a message/);
    expect(checkMessage('a'.repeat(40))).toMatch(/at most 32/);
    expect(checkMessage('abcdefghijklm')).toMatch(/at most 12/);
  });
});

// ---------------------------------------------------------------- Activity selection

/** Touching ends are allowed (the page's rule): one that starts at 4 fits after one that ends at 4. */
const apart = (a: Activity, b: Activity) => a.finish <= b.start || b.finish <= a.start;

function bestActivityCount(activities: Activity[]): number {
  let best = 0;
  for (let mask = 0; mask < 1 << activities.length; mask++) {
    const set = activities.filter((_, i) => mask & (1 << i));
    if (set.every((a, i) => set.slice(i + 1).every((b) => apart(a, b)))) best = Math.max(best, set.length);
  }
  return best;
}

function checkActivities(activities: Activity[]) {
  const run = runActivity(activities);
  const chosen = run.chosen.map((i) => activities[i]);
  chosen.forEach((a, i) => chosen.slice(i + 1).forEach((b) => expect(apart(a, b), `${a.name} and ${b.name}`).toBe(true)));
  expect(chosen.length).toBe(bestActivityCount(activities));
  return run;
}

describe('activity-selection trace', () => {
  it.each([
    ['default', activityPresets[0].text],
    ['ends that touch', '0-2, 2-4, 4-6, 6-8, 1-7, 3-5'],
  ])('keeps the contract: %s', (_, text) => {
    const run = runActivity(activitiesOf(text));
    expectTraceContract(activityTrace(run), 'activity-selection', run.steps);
  });

  it('every preset: no two chosen overlap, and the count equals brute force over every subset', () => {
    for (const preset of activityPresets) checkActivities(activitiesOf(preset.text));
    expect(runActivity(activitiesOf(activityPresets[0].text)).chosen.length).toBe(4);
  });

  it('random activities: no overlap, and as many as brute force', () => {
    const random = seeded(1971);
    for (let round = 0; round < 200; round++) {
      const pairs: [number, number][] = Array.from({ length: 1 + Math.floor(random() * 10) }, () => {
        const start = Math.floor(random() * 20);
        return [start, start + 1 + Math.floor(random() * 6)];
      });
      expectCountersNeverDown(activityTrace(checkActivities(makeActivities(pairs).activities!)));
    }
  });

  it("the result is the generator's own answer", () => {
    for (const preset of activityPresets) {
      const run = runActivity(activitiesOf(preset.text));
      const trace = activityTrace(run);
      expect(trace.steps.at(-1)!.change.line).toBe(6);
      expect(trace.result.summary).toMatch(new RegExp(`^${run.chosen.length} of ${run.activities.length} `));
      for (const i of run.chosen) expect(trace.result.summary).toContain(`${run.activities[i].name} (${run.activities[i].start} to ${run.activities[i].finish})`);
      expect(trace.result.stats).toEqual({ decided: run.activities.length, chosen: run.chosen.length, skipped: run.activities.length - run.chosen.length });
    }
  });

  it('empty and backwards activities give a message instead of steps', () => {
    expect(parsePairs('', 'activities', { min: 0, max: 24, most: 12, separator: '-', example: '1-4' }).error).toMatch(/Type some/);
    expect(makeActivities([]).error).toMatch(/at least one/);
    expect(makeActivities([[5, 3]]).error).toMatch(/ends before it starts/);
    expect(makeActivities([[4, 4]]).error).toMatch(/ends before it starts/);
  });
});

// ---------------------------------------------------------------- Fractional knapsack

/** Greedy by value per weight, written here with plain division. */
function greedyRatio(items: Item[], capacity: number): number {
  const order = [...items].sort((a, b) => b.value / b.weight - a.value / a.weight);
  let room = capacity;
  let value = 0;
  for (const item of order) {
    const take = Math.min(item.weight, room);
    value += (item.value * take) / item.weight;
    room -= take;
  }
  return value;
}

function bestWholeValue(items: Item[], capacity: number): number {
  let best = 0;
  for (let mask = 0; mask < 1 << items.length; mask++) {
    const set = items.filter((_, i) => mask & (1 << i));
    if (set.reduce((sum, item) => sum + item.weight, 0) <= capacity) best = Math.max(best, set.reduce((sum, item) => sum + item.value, 0));
  }
  return best;
}

function checkFractional(items: Item[], capacity: number) {
  const run = runFractional(items, capacity);
  expect(run.value).toBeCloseTo(greedyRatio(items, capacity), 9);
  expect(run.value).toBeGreaterThanOrEqual(bestWholeValue(items, capacity) - 1e-9);
  expect(run.taken.reduce((sum, w) => sum + w, 0)).toBeLessThanOrEqual(capacity);
  run.taken.forEach((w, i) => {
    expect(w).toBeGreaterThanOrEqual(0);
    expect(w).toBeLessThanOrEqual(items[i].weight);
  });
  // The value is what the amounts taken are worth.
  expect(run.value).toBeCloseTo(run.taken.reduce((sum, w, i) => sum + (items[i].value * w) / items[i].weight, 0), 9);
  return run;
}

describe('fractional-knapsack trace', () => {
  it.each([
    ['default', fractionalPresets[0]],
    ['everything fits', fractionalPresets[2]],
  ])('keeps the contract: %s', (_, preset) => {
    const { items, capacity } = itemsOf(preset);
    const run = runFractional(items, capacity);
    expectTraceContract(fractionalTrace(run), 'fractional-knapsack', run.steps);
  });

  it('every preset: value equals greedy by ratio, is at least the best 0/1 subset, and capacity holds', () => {
    for (const preset of fractionalPresets) {
      const { items, capacity } = itemsOf(preset);
      checkFractional(items, capacity);
    }
    const { items, capacity } = itemsOf(fractionalPresets[1]);
    expect(runFractional(items, capacity).value).toBe(240);
  });

  it('random items: the same three checks', () => {
    const random = seeded(1957);
    for (let round = 0; round < 200; round++) {
      const n = 1 + Math.floor(random() * 8);
      const weights = Array.from({ length: n }, () => 1 + Math.floor(random() * 40));
      const values = Array.from({ length: n }, () => 1 + Math.floor(random() * 200));
      expectCountersNeverDown(fractionalTrace(checkFractional(nameItems(weights, values), 1 + Math.floor(random() * 80))));
    }
  });

  it("the result is the generator's own answer", () => {
    for (const preset of fractionalPresets) {
      const { items, capacity } = itemsOf(preset);
      const run = runFractional(items, capacity);
      const trace = fractionalTrace(run);
      expect(trace.steps.at(-1)!.change.line).toBe(7);
      expect(trace.steps.at(-1)!.change.value).toBe(run.value);
      expect(trace.result.stats.valueInBag).toBe(run.value);
      expect(trace.result.stats.weightInBag).toBe(run.taken.reduce((sum, w) => sum + w, 0));
      expect(trace.result.summary).toContain(`total value ${Number.isInteger(run.value) ? run.value : Math.round(run.value * 100) / 100}.`);
    }
  });

  it('empty, zero and mismatched input give a message instead of steps', () => {
    expect(parseNumbers('', 'weights', { min: 1, max: 40, most: 8 }).error).toMatch(/Type some weights/);
    expect(parseNumbers('0, 3', 'weights', { min: 1, max: 40, most: 8 }).error).toMatch(/not a whole number from 1/);
    expect(parseNumbers('-2', 'values', { min: 1, max: 200, most: 8 }).error).toMatch(/not a whole number from 1/);
    expect(parseWhole('', 'capacity', 1, 80).error).toMatch(/whole number from 1 to 80/);
  });
});

// ---------------------------------------------------------------- Job scheduling with deadlines

/** The best profit over every schedule: each job is either left out or put in any free slot up to its deadline. */
function bestSchedule(jobs: Job[]): number {
  const latest = Math.max(...jobs.map((job) => job.deadline));
  const used = Array.from({ length: latest + 1 }, () => false);
  const go = (k: number): number => {
    if (k === jobs.length) return 0;
    let best = go(k + 1);
    for (let t = 1; t <= jobs[k].deadline; t++) {
      if (used[t]) continue;
      used[t] = true;
      best = Math.max(best, jobs[k].profit + go(k + 1));
      used[t] = false;
    }
    return best;
  };
  return go(0);
}

function checkJobs(jobs: Job[]) {
  const run = runJobs(jobs);
  const placed = run.slots.flatMap((j, t) => (t === 0 || j === -1 ? [] : [[j, t]]));
  for (const [j, t] of placed) expect(t, `${jobs[j].name} in slot ${t}`).toBeLessThanOrEqual(jobs[j].deadline);
  expect(new Set(placed.map(([j]) => j)).size).toBe(placed.length);
  expect(run.profit).toBe(placed.reduce((sum, [j]) => sum + jobs[j].profit, 0));
  expect(run.profit).toBe(bestSchedule(jobs));
  return run;
}

describe('job-scheduling trace', () => {
  it.each([
    ['default', jobsPresets[0]],
    ['everyone wants slot 1', jobsPresets[2]],
  ])('keeps the contract: %s', (_, preset) => {
    const run = runJobs(jobsOf(preset));
    expectTraceContract(jobsTrace(run), 'job-scheduling', run.steps);
  });

  it('every preset (deadlines with profits, one slot each): deadlines respected and profit equals brute force over schedules', () => {
    for (const preset of jobsPresets) checkJobs(jobsOf(preset));
    expect(runJobs(jobsOf(jobsPresets[1])).profit).toBe(142);
  });

  it('random jobs: the same checks', () => {
    const random = seeded(1962);
    for (let round = 0; round < 200; round++) {
      const n = 1 + Math.floor(random() * 7);
      const deadlines = Array.from({ length: n }, () => 1 + Math.floor(random() * 5));
      const profits = Array.from({ length: n }, () => 1 + Math.floor(random() * 60));
      expectCountersNeverDown(jobsTrace(checkJobs(nameJobs(deadlines, profits))));
    }
  });

  it("the result is the generator's own answer", () => {
    for (const preset of jobsPresets) {
      const run = runJobs(jobsOf(preset));
      const trace = jobsTrace(run);
      expect(trace.steps.at(-1)!.change.line).toBe(7);
      expect(trace.result.stats.profit).toBe(run.profit);
      expect(trace.result.summary).toContain(`total profit of ${run.profit}.`);
      expect(trace.result.stats.placed).toBe(run.slots.filter((j, t) => t > 0 && j !== -1).length);
      expect(trace.result.stats.placed + trace.result.stats.skipped).toBe(run.jobs.length);
    }
  });

  it('empty, out of range and mismatched input give a message instead of steps', () => {
    expect(parseNumbers('', 'deadlines', { min: 1, max: 8, most: 10 }).error).toMatch(/Type some deadlines/);
    expect(parseNumbers('0', 'deadlines', { min: 1, max: 8, most: 10 }).error).toMatch(/not a whole number from 1 to 8/);
    expect(parseNumbers('2, x', 'profits', { min: 1, max: 200, most: 10 }).error).toMatch(/"x"/);
  });
});

// ---------------------------------------------------------------- Convex hull

const turn = (o: Pt, a: Pt, b: Pt) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

/** Andrew's monotone chain, counter-clockwise, corners only (points on an edge are dropped). */
function monotoneChain(points: Pt[]): number[] {
  const order = points.map((_, i) => i).sort((a, b) => points[a].x - points[b].x || points[a].y - points[b].y);
  const half = (list: number[]) => {
    const out: number[] = [];
    for (const i of list) {
      while (out.length >= 2 && turn(points[out[out.length - 2]], points[out[out.length - 1]], points[i]) <= 0) out.pop();
      out.push(i);
    }
    return out;
  };
  const lower = half(order);
  const upper = half([...order].reverse());
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

function checkHull(points: Pt[]) {
  const run = runHull(points);
  const reference = monotoneChain(points);
  if (reference.length < 3) {
    // Every point on one line: the page gives the segment's two ends.
    expect([...run.hull].sort()).toEqual([...reference].sort());
  } else {
    // Same corners in the same counter-clockwise order, started at the page's pivot (lowest, then leftmost).
    const pivot = run.hull[0];
    const at = reference.indexOf(pivot);
    expect(at).toBeGreaterThanOrEqual(0);
    expect(run.hull).toEqual([...reference.slice(at), ...reference.slice(0, at)]);
    const lowest = points.reduce((best, p, i) => (p.y < points[best].y || (p.y === points[best].y && p.x < points[best].x) ? i : best), 0);
    expect(pivot).toBe(lowest);
    // Every point is on or inside the hull.
    for (const p of points) run.hull.forEach((a, k) => expect(turn(points[a], points[run.hull[(k + 1) % run.hull.length]], p)).toBeGreaterThanOrEqual(0));
  }
  return run;
}

describe('convex-hull trace', () => {
  it.each([
    ['default', hullPresets[0].text],
    ['points on the edges', hullPresets[2].text],
    ['all on one line', hullPresets[4].text],
  ])('keeps the contract: %s', (_, text) => {
    const run = runHull(pointsOf(text));
    expectTraceContract(hullTrace(run), 'convex-hull', run.steps);
  });

  it('every preset: the hull equals an independent monotone chain, counter-clockwise, edge points left out', () => {
    for (const preset of hullPresets) checkHull(pointsOf(preset.text));
  });

  it('random points, including many on shared lines: the same checks', () => {
    const random = seeded(1972);
    for (let round = 0; round < 300; round++) {
      // A coarse grid makes repeated x, y and collinear points common.
      const grid = round % 2 === 0 ? 5 : 100;
      const seen = new Set<string>();
      const points: Pt[] = [];
      const n = 3 + Math.floor(random() * 15);
      while (points.length < n && seen.size < (grid + 1) ** 2) {
        const p = { x: Math.floor(random() * (grid + 1)) * (100 / grid), y: Math.floor(random() * (grid + 1)) * (100 / grid) };
        if (seen.has(`${p.x},${p.y}`)) continue;
        seen.add(`${p.x},${p.y}`);
        points.push(p);
      }
      expect(checkPoints(points)).toBeUndefined();
      expectCountersNeverDown(hullTrace(checkHull(points)));
    }
  });

  it("the result is the generator's own answer", () => {
    for (const preset of hullPresets) {
      const run = runHull(pointsOf(preset.text));
      const trace = hullTrace(run);
      expect(trace.steps.at(-1)!.change.kind).toBe('done');
      expect(trace.steps.at(-1)!.change.stack).toEqual(run.hull);
      for (const i of run.hull) expect(trace.result.summary).toContain(`(${run.points[i].x}, ${run.points[i].y})`);
      expect(trace.result.stats.pops).toBe(run.steps.filter((s) => s.kind === 'pop').length);
      // Every point but the pivot and the first in angle order is pushed once; each pop removes one of those.
      expect(trace.result.stats.pushes - trace.result.stats.pops).toBe(run.hull.length - 2);
    }
  });

  it('too few, repeated and off-board points give a message instead of steps', () => {
    expect(checkPoints([])).toMatch(/at least three/);
    expect(checkPoints([{ x: 1, y: 1 }, { x: 2, y: 2 }])).toMatch(/at least three/);
    expect(checkPoints([{ x: 1, y: 1 }, { x: 1, y: 1 }, { x: 5, y: 5 }])).toMatch(/both at/);
    expect(parsePoints('10,200', { size: 100, most: 20, least: 0 }).error).toMatch(/off the board/);
    expect(parsePoints('10,20 30', { size: 100, most: 20, least: 0 }).error).toMatch(/only one number/);
  });
});

// ---------------------------------------------------------------- Closest pair of points

function bruteMin(points: CPoint[]): number {
  let best = Infinity;
  for (let i = 0; i < points.length; i++) {
    for (let j = i + 1; j < points.length; j++) best = Math.min(best, (points[i].x - points[j].x) ** 2 + (points[i].y - points[j].y) ** 2);
  }
  return best;
}

function checkClosestPair(points: CPoint[]) {
  const best = bruteMin(points);
  const runs = [runDivide(points), runBrute(points)];
  for (const run of runs) {
    const [a, b] = run.pair;
    expect(a).not.toBe(b);
    expect(run.d2).toBe(best);
    expect((points[a].x - points[b].x) ** 2 + (points[a].y - points[b].y) ** 2).toBe(best);
  }
  expect(runs[1].checks).toBe((points.length * (points.length - 1)) / 2);
  return runs;
}

describe('closest-pair trace', () => {
  it.each([
    ['default, divide and conquer', closestPresets[0].text, 'divide'],
    ['default, brute force', closestPresets[0].text, 'brute'],
    ['a grid, divide and conquer', closestPresets[3].text, 'divide'],
  ] as const)('keeps the contract: %s', (_, text, method) => {
    const points = pointsOf(text);
    const run = method === 'divide' ? runDivide(points) : runBrute(points);
    expectTraceContract(closestTrace(run, method), 'closest-pair', run.steps);
  });

  it('every preset: both methods give the distance a search of every pair gives', () => {
    for (const preset of closestPresets) checkClosestPair(pointsOf(preset.text));
  });

  it('random points: the same check', () => {
    const random = seeded(1975);
    for (let round = 0; round < 300; round++) {
      const grid = round % 2 === 0 ? 10 : 100;
      const seen = new Set<string>();
      const points: CPoint[] = [];
      const n = 2 + Math.floor(random() * 14);
      while (points.length < n) {
        const p = { x: Math.floor(random() * (grid + 1)) * (100 / grid), y: Math.floor(random() * (grid + 1)) * (100 / grid) };
        if (seen.has(`${p.x},${p.y}`)) continue;
        seen.add(`${p.x},${p.y}`);
        points.push(p);
      }
      const [divide, brute] = checkClosestPair(points);
      expectCountersNeverDown(closestTrace(divide, 'divide'));
      expectCountersNeverDown(closestTrace(brute, 'brute'));
    }
  });

  it("the result is the generator's own answer", () => {
    for (const preset of closestPresets) {
      const points = pointsOf(preset.text);
      for (const method of ['divide', 'brute'] as const) {
        const run = method === 'divide' ? runDivide(points) : runBrute(points);
        const trace = closestTrace(run, method);
        const last = trace.steps.at(-1)!.change;
        expect(last.kind).toBe('done');
        expect(last.best).toEqual(run.pair);
        expect(last.bestD2).toBe(run.d2);
        expect(trace.result.stats.distances).toBe(run.checks);
        const [a, b] = run.pair;
        expect(trace.result.summary).toContain(`(${points[a].x}, ${points[a].y})`);
        expect(trace.result.summary).toContain(`(${points[b].x}, ${points[b].y})`);
      }
    }
  });

  it('too few and repeated points give a message instead of steps', () => {
    expect(checkClosest(pointsOf(''))).toMatch(/at least two/);
    expect(checkClosest([{ x: 3, y: 3 }])).toMatch(/at least two/);
    expect(checkClosest([{ x: 3, y: 3 }, { x: 3, y: 3 }])).toMatch(/both at/);
    expect(parsePoints('5,5 a', { size: 100, most: 15, least: 0 }).error).toMatch(/"a"/);
  });
});

// ---------------------------------------------------------------- Pages

describe('greedy pages show the steps as text', () => {
  it.each(topics.map((topic) => [topic.id, topic] as const))('%s has a step-by-step region with the text version', (_id, topic) => {
    const html = renderToString(topic.render());
    expect(html).toContain('role="region"');
    expect(html).toContain(`aria-label="${topic.name}, step by step"`);
    expect(html.replace(/<!-- -->/g, '')).toMatch(/All \d+ steps as text/);
  });
});

// ---------------------------------------------------------------- Edge cases and counters checked against the steps

describe('huffman-coding trace: edge cases', () => {
  it('twelve letters once each, a space, two letters, a lopsided count', () => {
    // Twelve equal counts: eight 4-bit codes and four 3-bit codes, 44 bits.
    expect(checkHuffman('abcdefghijkl').bits.length).toBe(44);
    for (const message of ['a b', 'ab', 'aaaaaaab', ' ']) checkHuffman(message);
    const trace = huffmanTrace(runHuffman('a b'));
    expectTraceContract(trace, 'huffman-coding', runHuffman('a b').steps);
    for (const step of trace.steps) expect(step.a11y).not.toContain('␣');
  });

  it('counters equal the steps counted one by one', () => {
    const run = runHuffman('she sells sea shells');
    const trace = huffmanTrace(run);
    trace.steps.forEach((step, i) => {
      const upTo = run.steps.slice(0, i + 1);
      expect(step.counters.lettersCounted).toBe(upTo.filter((s) => s.kind === 'count').length);
      expect(step.counters.joins).toBe(upTo.filter((s) => s.kind === 'join').length);
      expect(step.counters.codesRead).toBe(upTo.filter((s) => s.kind === 'code').length);
      expect(step.counters.lettersDecoded).toBe(upTo.filter((s) => s.kind === 'decode').length);
    });
  });
});

describe('activity-selection trace: edge cases', () => {
  it('one activity, three identical ones, one long one over short ones', () => {
    expect(checkActivities(activitiesOf('1-4')).chosen.length).toBe(1);
    expect(checkActivities(activitiesOf('1-4, 1-4, 1-4')).chosen.length).toBe(1);
    expect(checkActivities(activitiesOf('0-10, 1-2, 2-3, 3-4')).chosen.length).toBe(3);
  });

  it('counters equal the choose and skip steps counted one by one', () => {
    const run = runActivity(activitiesOf(activityPresets[0].text));
    activityTrace(run).steps.forEach((step, i) => {
      const upTo = run.steps.slice(0, i + 1);
      expect(step.counters.chosen).toBe(upTo.filter((s) => s.line === 4).length);
      expect(step.counters.skipped).toBe(upTo.filter((s) => s.line === 5).length);
    });
  });
});

describe('fractional-knapsack trace: edge cases', () => {
  it('equal ratios, a bag of 1 against a heavy item, a bag bigger than everything', () => {
    expect(checkFractional(nameItems([5, 5, 5], [10, 10, 10]), 7).value).toBe(14);
    expect(checkFractional(nameItems([40], [1]), 1).value).toBeCloseTo(0.025, 12);
    expect(checkFractional(nameItems([10, 20], [60, 100]), 80).value).toBe(160);
  });

  it('counters equal the rate and take steps counted one by one', () => {
    const { items, capacity } = itemsOf(fractionalPresets[0]);
    const run = runFractional(items, capacity);
    fractionalTrace(run).steps.forEach((step, i) => {
      const upTo = run.steps.slice(0, i + 1);
      expect(step.counters.itemsRated).toBe(upTo.filter((s) => s.line === 0).length);
      expect(step.counters.itemsTaken).toBe(upTo.filter((s) => s.line === 5 || s.line === 6).length);
    });
  });
});

describe('job-scheduling trace: edge cases', () => {
  it('everything due at time 1, one job, equal profits, late deadlines only', () => {
    expect(checkJobs(nameJobs([1, 1, 1], [5, 5, 5])).profit).toBe(5);
    expect(checkJobs(nameJobs([1], [7])).profit).toBe(7);
    expect(checkJobs(nameJobs([2, 1, 2, 1], [10, 20, 30, 40])).profit).toBe(70);
    expect(checkJobs(nameJobs([8, 8], [1, 1])).profit).toBe(2);
  });

  it('counters equal the slot, place and skip steps counted one by one', () => {
    const run = runJobs(jobsOf(jobsPresets[0]));
    const trace = jobsTrace(run);
    trace.steps.forEach((step, i) => {
      const upTo = run.steps.slice(0, i + 1);
      expect(step.counters.slotsTried).toBe(upTo.filter((s) => s.line === 4 || s.line === 5).length);
      expect(step.counters.placed).toBe(upTo.filter((s) => s.line === 5).length);
      expect(step.counters.skipped).toBe(upTo.filter((s) => s.line === 6).length);
    });
    expect(trace.steps.find((step) => step.change.line === 5)!.a11y).toMatch(/Slots now: .* in slot \d/);
  });
});

describe('convex-hull trace: edge cases', () => {
  it('a square with its centre and edge midpoints, a vertical line, a triangle', () => {
    const square = pointsOf('0,0 10,0 10,10 0,10 5,5 5,0 10,5 5,10 0,5');
    expect(checkHull(square).hull).toEqual([0, 1, 2, 3]);
    expect(checkHull(pointsOf('5,0 5,3 5,9')).hull).toEqual([0, 2]);
    expect(checkHull(pointsOf('50,50 0,0 100,0')).hull).toEqual([1, 2, 0]);
    expect(checkHull(pointsOf('0,0 1,1 2,2 3,3 3,0 0,3')).hull).toEqual([0, 4, 3, 5]);
  });

  it('counters equal the turn tests, pushes and pops counted one by one', () => {
    const run = runHull(pointsOf(hullPresets[0].text));
    hullTrace(run).steps.forEach((step, i) => {
      const upTo = run.steps.slice(0, i + 1);
      expect(step.counters.turnTests).toBe(upTo.filter((s) => s.cross !== undefined).length);
      expect(step.counters.pushes).toBe(upTo.filter((s) => s.kind === 'push').length);
      expect(step.counters.pops).toBe(upTo.filter((s) => s.kind === 'pop').length);
    });
  });
});

describe('closest-pair trace: edge cases', () => {
  it('two points, points on one vertical line, a grid with many equal distances, a strip pair', () => {
    for (const text of ['0,0 3,4', '0,0 0,1 0,2 0,3 0,4', '0,0 10,0 20,0 0,10 10,10 20,10', '50,0 50,10 50,20 49,5 51,15']) checkClosestPair(pointsOf(text));
    expect(closestTrace(runDivide(pointsOf('0,0 3,4')), 'divide').result.summary).toMatch(/measured 1 distance;/);
  });

  it('the distances counter equals the measuring steps counted one by one, for both methods', () => {
    const points = pointsOf(closestPresets[0].text);
    for (const method of ['divide', 'brute'] as const) {
      const run = method === 'divide' ? runDivide(points) : runBrute(points);
      closestTrace(run, method).steps.forEach((step, i) => {
        expect(step.counters.distances).toBe(run.steps.slice(0, i + 1).filter((s) => s.kind === 'compare').length);
      });
    }
  });
});
