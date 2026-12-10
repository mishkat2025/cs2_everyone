// Tests for the greedy pack. Every greedy answer is checked against a brute
// force that tries every choice on many random small inputs, against
// textbook examples, and every page is drawn at every step of its opening run.

import { renderToString } from 'react-dom/server';
import { describe, expect, it, vi } from 'vitest';
import { parseCode, type Sources } from '../../dsa/code';
import { activityPseudocode, greedyBy, makeActivities, runActivity, type Activity } from './activity';
import { activitySources } from './activityCode';
import { bestWhole, fractionalPseudocode, greedyWhole, nameItems, runFractional } from './fractional';
import { fractionalSources } from './fractionalCode';
import { bestProfit, jobsPseudocode, nameJobs, runJobs } from './jobs';
import { jobsSources } from './jobsCode';
import { buildHuffman, checkMessage, huffmanPseudocode, runHuffman } from './huffman';
import { huffmanSources } from './huffmanCode';
import { topics } from './index';
import { parseNumbers, parsePairs, parsePoints, parseWhole } from './parse';

// The pages are drawn without a browser, so nothing can press "next". This
// stand-in for the step player lets a test choose the step to draw.
const stage = vi.hoisted(() => ({ step: 0, total: 0 }));
vi.mock('../../hooks/usePlayer', () => ({
  usePlayer: (total: number) => {
    stage.total = total;
    const nothing = () => {};
    return { step: Math.min(stage.step, total), total, playing: false, speed: 1, setSpeed: nothing, goTo: nothing, next: nothing, previous: nothing, toggle: nothing };
  },
  usePlayerKeys: () => {},
}));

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
const random = seeded(1952);
const between = (low: number, high: number) => low + Math.floor(random() * (high - low + 1));

/** Every @@N marker in the four languages points at a real pseudocode line, and every language marks the same lines. */
function checkMarkers(sources: Sources, pseudocode: string[]) {
  const marked = (Object.keys(sources) as (keyof Sources)[]).map((language) => {
    const steps = parseCode(sources[language])
      .map((line) => line.step)
      .filter((step): step is number => step !== undefined);
    for (const step of steps) expect(step).toBeLessThan(pseudocode.length);
    return [...new Set(steps)].sort((a, b) => a - b);
  });
  for (const lines of marked) expect(lines).toEqual(marked[0]);
}

describe('reading the input', () => {
  it('reads numbers, pairs and points, and explains what is wrong', () => {
    expect(parseNumbers('4, 2 7', 'weights', { min: 1, max: 9, most: 5 })).toEqual({ value: [4, 2, 7] });
    expect(parseNumbers('', 'weights', { min: 1, max: 9, most: 5 }).error).toBeDefined();
    expect(parseNumbers('1, x', 'weights', { min: 1, max: 9, most: 5 }).error).toMatch(/"x"/);
    expect(parseNumbers('1,2,3,4,5,6', 'weights', { min: 1, max: 9, most: 5 }).error).toMatch(/at most 5/);
    expect(parseWhole('7', 'capacity', 1, 9)).toEqual({ value: 7 });
    expect(parseWhole('10', 'capacity', 1, 9).error).toBeDefined();
    const pairs = { min: 0, max: 24, most: 4, separator: '-', example: '1-4' };
    expect(parsePairs('1-4, 3-5,(2 6)', 'activities', pairs)).toEqual({ value: [[1, 4], [3, 5], [2, 6]] });
    expect(parsePairs('1-4, 3', 'activities', pairs).error).toMatch(/"3"/);
    expect(parsePairs('1-40', 'activities', pairs).error).toMatch(/0 to 24/);
    expect(parsePairs('', 'activities', pairs).error).toBeDefined();
    const board = { size: 100, most: 4, least: 2 };
    expect(parsePoints('10,20  30, 40;(50,60)', board)).toEqual({ value: [{ x: 10, y: 20 }, { x: 30, y: 40 }, { x: 50, y: 60 }] });
    expect(parsePoints('10,20 30', board).error).toMatch(/only one number/);
    expect(parsePoints('10,20 30,140', board).error).toMatch(/off the board/);
    expect(parsePoints('10,20 a,b', board).error).toMatch(/"a"/);
    expect(parsePoints('10,20', board).error).toMatch(/at least 2/);
    expect(parsePoints('1,1 2,2 3,3 4,4 5,5', board).error).toMatch(/at most 4/);
  });
});

/** The smallest possible total of count × code length, found by trying every order of joining two trees. */
function bestCost(weights: number[]): number {
  if (weights.length <= 1) return 0;
  let best = Infinity;
  for (let i = 0; i < weights.length; i++) {
    for (let j = i + 1; j < weights.length; j++) {
      const rest = weights.filter((_, k) => k !== i && k !== j);
      // Joining two trees adds their weight once more for every letter below: that is the cost of the join.
      best = Math.min(best, weights[i] + weights[j] + bestCost([...rest, weights[i] + weights[j]]));
    }
  }
  return best;
}

describe('Huffman coding', () => {
  it('builds the textbook tree for abracadabra', () => {
    const h = buildHuffman('abracadabra');
    expect(h.symbols).toEqual(['a', 'b', 'r', 'c', 'd']);
    expect(h.counts).toEqual([5, 2, 2, 1, 1]);
    expect(h.codes).toEqual(['0', '110', '111', '100', '101']);
    expect(h.bits).toBe('01101110100010101101110');
    expect(h.bits.length).toBe(23);
  });

  it('gives eight equally common letters three bits each', () => {
    const h = buildHuffman('abcdefgh');
    expect(h.codes.every((code) => code.length === 3)).toBe(true);
  });

  it('gives a message of one repeated letter the code 0', () => {
    const trace = runHuffman('aaaa');
    expect(trace.codes).toEqual(['0']);
    expect(trace.bits).toBe('0000');
    expect(trace.steps.at(-1)!.decoded).toBe(4);
  });

  it('makes prefix-free codes of the smallest possible total length on random messages', () => {
    for (let round = 0; round < 150; round++) {
      const alphabet = 'abcdef'.slice(0, between(2, 6));
      const message = Array.from({ length: between(2, 18) }, () => alphabet[between(0, alphabet.length - 1)]).join('');
      const h = buildHuffman(message);
      // No code is the start of another.
      for (const a of h.codes) for (const b of h.codes) if (a !== b) expect(b.startsWith(a)).toBe(false);
      const cost = h.codes.reduce((sum, code, i) => sum + code.length * h.counts[i], 0);
      expect(cost).toBe(h.bits.length);
      if (h.symbols.length > 1) expect(cost).toBe(bestCost(h.counts));
      // Decoding the steps gives the message back.
      const trace = runHuffman(message);
      const decoded = trace.steps.filter((step) => step.kind === 'decode').map((step) => message[step.decoding!.index]);
      expect(decoded.join('')).toBe(message);
      const pieces = trace.steps.filter((step) => step.kind === 'decode').map((step) => trace.bits.slice(step.decoding!.from, step.decoding!.to));
      expect(pieces.join('')).toBe(trace.bits);
    }
  });

  it('records the steps in order, and refuses messages that do not fit', () => {
    const trace = runHuffman('abracadabra');
    expect(trace.steps.map((step) => step.kind).join(' ')).toBe(
      'count count count count count queue pick join pick join pick join pick join code code code code code encode ' + 'decode '.repeat(11).trim(),
    );
    expect(trace.steps.every((step) => step.line >= 0 && step.line < huffmanPseudocode.length && step.note.length > 10)).toBe(true);
    expect(checkMessage('')).toBeDefined();
    expect(checkMessage('x'.repeat(40))).toMatch(/at most/);
    expect(checkMessage('abcdefghijklmnop')).toMatch(/different/);
    expect(checkMessage('hello')).toBeUndefined();
    checkMarkers(huffmanSources, huffmanPseudocode);
  });
});

/** The most activities that fit without overlapping, found by trying every subset. */
function mostActivities(activities: Activity[]): number {
  let best = 0;
  for (let mask = 0; mask < 1 << activities.length; mask++) {
    const picked = activities.filter((_, i) => mask & (1 << i)).sort((a, b) => a.start - b.start);
    if (picked.every((a, i) => i === 0 || a.start >= picked[i - 1].finish)) best = Math.max(best, picked.length);
  }
  return best;
}

describe('activity selection', () => {
  it('finds the textbook answer (CLRS 16.1): four activities', () => {
    const pairs: [number, number][] = [[1, 4], [3, 5], [0, 6], [5, 7], [3, 9], [5, 9], [6, 10], [8, 11], [8, 12], [2, 14], [12, 16]];
    const trace = runActivity(makeActivities(pairs).activities!);
    expect(trace.chosen.map((i) => pairs[i])).toEqual([[1, 4], [5, 7], [8, 11], [12, 16]]);
    expect(trace.steps.length).toBe(pairs.length + 3);
    expect(trace.steps.every((step) => step.line >= 0 && step.line < activityPseudocode.length)).toBe(true);
  });

  it('takes as many activities as a brute force, on random inputs', () => {
    for (let round = 0; round < 300; round++) {
      const pairs = Array.from({ length: between(1, 9) }, (): [number, number] => {
        const start = between(0, 20);
        return [start, start + between(1, 8)];
      });
      const activities = makeActivities(pairs).activities!;
      const trace = runActivity(activities);
      const best = mostActivities(activities);
      expect(trace.chosen.length).toBe(best);
      expect(greedyBy(activities, 'finish').length).toBe(best);
      // The other two rules never beat it.
      expect(greedyBy(activities, 'shortest').length).toBeLessThanOrEqual(best);
      expect(greedyBy(activities, 'start').length).toBeLessThanOrEqual(best);
      // The chosen ones never overlap.
      const chosen = trace.chosen.map((i) => activities[i]);
      expect(chosen.every((a, i) => i === 0 || a.start >= chosen[i - 1].finish)).toBe(true);
    }
  });

  it('shows the two other rules failing on their presets, and refuses bad activities', () => {
    const shortest = makeActivities([[0, 5], [4, 7], [6, 11], [10, 13], [12, 17]]).activities!;
    expect(greedyBy(shortest, 'shortest').length).toBe(2);
    expect(greedyBy(shortest, 'finish').length).toBe(3);
    const start = makeActivities([[0, 12], [1, 3], [4, 6], [7, 9], [10, 11], [13, 15]]).activities!;
    expect(greedyBy(start, 'start').length).toBe(2);
    expect(greedyBy(start, 'finish').length).toBe(5);
    expect(makeActivities([[4, 2]]).error).toMatch(/ends before it starts/);
    expect(makeActivities([[4, 4]]).error).toBeDefined();
    checkMarkers(activitySources, activityPseudocode);
  });
});

describe('fractional knapsack', () => {
  it('finds the textbook answer: 240 from weights 10, 20, 30 and values 60, 100, 120 in a bag of 50', () => {
    const trace = runFractional(nameItems([10, 20, 30], [60, 100, 120]), 50);
    expect(trace.value).toBe(240);
    expect(trace.taken).toEqual([10, 20, 20]);
    // Whole items: greedy gets 160, the best is 220.
    const items = trace.items;
    expect(greedyWhole(items, 50).reduce((s, i) => s + items[i].value, 0)).toBe(160);
    expect(bestWhole(items, 50).reduce((s, i) => s + items[i].value, 0)).toBe(220);
  });

  it('matches an independent answer on random inputs: cut every item into unit pieces and keep the best pieces', () => {
    for (let round = 0; round < 300; round++) {
      const n = between(1, 7);
      const weights = Array.from({ length: n }, () => between(1, 12));
      const values = Array.from({ length: n }, () => between(1, 60));
      const capacity = between(1, 40);
      const trace = runFractional(nameItems(weights, values), capacity);
      const pieces = weights.flatMap((w, i) => Array.from({ length: w }, () => values[i] / w)).sort((a, b) => b - a);
      const best = pieces.slice(0, capacity).reduce((s, p) => s + p, 0);
      expect(trace.value).toBeCloseTo(best, 9);
      // At most one item is cut, and the bag is never over full.
      expect(trace.taken.filter((amount, i) => amount > 0 && amount < weights[i]).length).toBeLessThanOrEqual(1);
      expect(trace.taken.reduce((s, a) => s + a, 0)).toBe(Math.min(capacity, weights.reduce((s, w) => s + w, 0)));
      // Cutting can only help: the fractional value is at least the whole-item best.
      const whole = bestWhole(trace.items, capacity).reduce((s, i) => s + values[i], 0);
      expect(trace.value).toBeGreaterThanOrEqual(whole - 1e-9);
      expect(trace.steps.every((step) => step.line >= 0 && step.line < fractionalPseudocode.length && step.note.length > 10)).toBe(true);
    }
    checkMarkers(fractionalSources, fractionalPseudocode);
  });
});

describe('job scheduling with deadlines', () => {
  it('finds the textbook answer: jobs a, c, e for a profit of 142', () => {
    const trace = runJobs(nameJobs([2, 1, 2, 1, 3], [100, 19, 27, 25, 15]));
    expect(trace.profit).toBe(142);
    // Slot 1 holds c, slot 2 holds a, slot 3 holds e.
    expect(trace.slots.slice(1)).toEqual([2, 0, 4]);
    expect(trace.steps.at(-1)!.line).toBe(jobsPseudocode.length - 1);
  });

  it('earns as much as a brute force over every set of jobs, on random inputs', () => {
    for (let round = 0; round < 300; round++) {
      const n = between(1, 8);
      const jobs = nameJobs(
        Array.from({ length: n }, () => between(1, 5)),
        Array.from({ length: n }, () => between(1, 30)),
      );
      const trace = runJobs(jobs);
      expect(trace.profit).toBe(bestProfit(jobs));
      // Every placed job is in a slot at or before its deadline, and no job is placed twice.
      trace.slots.forEach((j, t) => {
        if (t > 0 && j !== -1) expect(t).toBeLessThanOrEqual(jobs[j].deadline);
      });
      const placed = trace.slots.filter((j) => j !== -1);
      expect(new Set(placed).size).toBe(placed.length);
      expect(trace.steps.every((step) => step.line >= 0 && step.line < jobsPseudocode.length && step.note.length > 10)).toBe(true);
    }
    checkMarkers(jobsSources, jobsPseudocode);
  });
});

describe('pages', () => {
  it.each(topics.map((topic) => [topic.id, topic] as const))('%s draws', (_id, topic) => {
    stage.step = 0;
    const html = renderToString(topic.render());
    expect(html.length).toBeGreaterThan(200);
    expect(html).toContain('Step by step');
    expect(html).toContain('How it works');
  });

  it.each(topics.map((topic) => [topic.id, topic] as const))('%s draws every step of its opening run', (_id, topic) => {
    stage.step = 0;
    renderToString(topic.render());
    const total = stage.total;
    expect(total).toBeGreaterThanOrEqual(10);
    expect(total).toBeLessThanOrEqual(120);
    for (let step = 1; step <= total; step++) {
      stage.step = step;
      expect(renderToString(topic.render()).length).toBeGreaterThan(200);
    }
    stage.step = 0;
  });

  it('lists every topic with the id and group it was given', () => {
    expect(topics.map((topic) => [topic.id, topic.group])).toEqual([
      ['huffman-coding', 'Greedy'],
      ['activity-selection', 'Greedy'],
      ['fractional-knapsack', 'Greedy'],
      ['job-scheduling', 'Greedy'],
    ]);
    for (const topic of topics) expect(topic.summary.length).toBeLessThan(190);
  });
});
