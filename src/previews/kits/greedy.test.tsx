import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { greedyBy, makeActivities, runActivity } from '../../packs/greedy/activity';
import { dist2, runBrute, runDivide } from '../../packs/greedy/closest';
import { nameItems, runFractional } from '../../packs/greedy/fractional';
import { buildHuffman, runHuffman } from '../../packs/greedy/huffman';
import { cross, runHull } from '../../packs/greedy/hull';
import { bestProfit, nameJobs, runJobs } from '../../packs/greedy/jobs';
import { MAX_FRAMES } from '../index';
import { ACTIVITIES, CAPACITY, CLOSEST_POINTS, HULL_POINTS, ITEMS, JOBS, MESSAGE, ids, kit, type GreedyFrame } from './greedy';

const framesOf = <K extends GreedyFrame['kind']>(id: string, kind: K) => {
  const frames = kit.frames(id) as GreedyFrame[];
  for (const frame of frames) expect(frame.kind).toBe(kind);
  return frames as Extract<GreedyFrame, { kind: K }>[];
};
const sorted = (list: number[]) => [...list].sort((a, b) => a - b);

describe('the greedy kit', () => {
  it('draws the six greedy and geometry topics and nothing else', () => {
    expect(ids).toEqual(['huffman-coding', 'activity-selection', 'fractional-knapsack', 'job-scheduling', 'convex-hull', 'closest-pair']);
    expect(kit.frames('no-such-topic')).toBeUndefined();
    expect(kit.frames('toString')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with very little text', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      const text = html.replace(/<[^>]*>/g, '');
      expect(text.length).toBeLessThanOrEqual(16);
    }
  });

  it.each(ids)('%s: every shape stays inside the picture', (id) => {
    for (const frame of kit.frames(id)!) {
      const html = renderToString(<kit.Picture frame={frame} />);
      // Circles and line ends are given in picture units: none may leave the 80 by 56 box.
      for (const [, name, value] of html.matchAll(/ (cx|cy|x1|x2|y1|y2)="([^"]+)"/g)) {
        const most = name.includes('x') ? 80 : 56;
        expect(Number(value), `${name} in ${id}`).toBeGreaterThanOrEqual(0);
        expect(Number(value), `${name} in ${id}`).toBeLessThanOrEqual(most);
      }
      // Boxes: the rectangle plus the place it slides to must stay inside the 6 unit padding, and be at least 2 units across.
      for (const [, g, x, y, w, h] of html.matchAll(/<g([^>]*)><rect x="([^"]+)" y="([^"]+)" width="([^"]+)" height="([^"]+)"/g)) {
        const slide = g.match(/translate\(([-\d.e]+)px, ([-\d.e]+)px\)/);
        const left = Number(x) + Number(slide?.[1] ?? 0);
        const top = Number(y) + Number(slide?.[2] ?? 0);
        expect(left, `box left in ${id}`).toBeGreaterThanOrEqual(6 - 1e-9);
        expect(top, `box top in ${id}`).toBeGreaterThanOrEqual(6 - 1e-9);
        expect(left + Number(w), `box right in ${id}`).toBeLessThanOrEqual(74 + 1e-9);
        expect(top + Number(h), `box bottom in ${id}`).toBeLessThanOrEqual(50 + 1e-9);
        expect(Number(w), `box width in ${id}`).toBeGreaterThanOrEqual(2);
        expect(Number(h), `box height in ${id}`).toBeGreaterThanOrEqual(2);
      }
      // Circles keep inside the padding too, and any text is at least 7 units high.
      for (const [, cx, cy, r] of html.matchAll(/<circle cx="([^"]+)" cy="([^"]+)" r="([^"]+)"/g)) {
        expect(Number(cx) - Number(r), `circle in ${id}`).toBeGreaterThanOrEqual(6 - 1e-9);
        expect(Number(cx) + Number(r), `circle in ${id}`).toBeLessThanOrEqual(74 + 1e-9);
        expect(Number(cy) - Number(r), `circle in ${id}`).toBeGreaterThanOrEqual(6 - 1e-9);
        expect(Number(cy) + Number(r), `circle in ${id}`).toBeLessThanOrEqual(50 + 1e-9);
      }
      for (const [, size] of html.matchAll(/font-size="([^"]+)"/g)) expect(Number(size), `text in ${id}`).toBeGreaterThanOrEqual(7);
    }
  });

  it.each(ids)('%s: the picture changes from frame to frame', (id) => {
    const pictures = kit.frames(id)!.map((frame) => renderToString(<kit.Picture frame={frame} />));
    for (let i = 1; i < pictures.length; i++) expect(pictures[i], `frame ${i} of ${id}`).not.toBe(pictures[i - 1]);
  });

  it('closest-pair: the dividing line stays on screen while each half hands back its answer', () => {
    const frames = kit.frames('closest-pair') as Extract<GreedyFrame, { kind: 'closest' }>[];
    const split = runDivide(CLOSEST_POINTS).steps.find((step) => step.kind === 'split')!;
    const halves = frames.filter((frame) => frame.dots.some((dot) => dot.dim));
    expect(halves).toHaveLength(2);
    for (const frame of halves) expect(frame.lineX).toBe(split.lineX);
  });
});

describe('the pictures come from the topics\' own steps', () => {
  it('huffman-coding: starts with the four letters, and ends with each letter as deep as its code is long', () => {
    const frames = framesOf('huffman-coding', 'huffman');
    const own = buildHuffman(MESSAGE);
    expect(own.symbols).toEqual(['a', 'b', 'c', 'd']);
    expect(frames[0].nodes.map((node) => node.text)).toEqual(own.symbols);
    const last = frames[frames.length - 1];
    expect(last.nodes).toHaveLength(own.nodes.length);
    // A letter's depth in the tree is the length of its code.
    own.symbols.forEach((symbol, i) => {
      const leaf = last.nodes.find((node) => node.text === symbol)!;
      expect(leaf.depth, symbol).toBe(own.codes[i].length);
    });
    expect(own.codes).toEqual(['0', '10', '111', '110']);
    // The root weighs the whole message, and is the node made last.
    const root = last.nodes.find((node) => node.parent === undefined)!;
    expect(root.id).toBe(own.root);
    expect(root.text).toBe(String([...MESSAGE].length));
    expect(root.tone).toBe('done');
    // Every join in the tree is one the algorithm made: the parent weighs what its two children weigh.
    for (const join of own.joins) {
      expect(last.nodes[join.x].parent).toBe(join.made);
      expect(last.nodes[join.y].parent).toBe(join.made);
    }
    // The tree only grows, and the trace's own bit count follows from the depths.
    for (let i = 1; i < frames.length; i++) expect(frames[i].nodes.length).toBeGreaterThanOrEqual(frames[i - 1].nodes.length);
    const bits = own.symbols.reduce((sum, symbol, i) => sum + own.counts[i] * last.nodes.find((node) => node.text === symbol)!.depth, 0);
    expect(bits).toBe(runHuffman(MESSAGE).bits.length);
  });

  it('activity-selection: starts with nothing decided, and ends with the activities the rule chooses', () => {
    const frames = framesOf('activity-selection', 'activity');
    const activities = makeActivities(ACTIVITIES).activities!;
    const own = runActivity(activities);
    expect(frames[0].rows.every((row) => row.state === 'wait')).toBe(true);
    expect(frames[0].rows.map((row) => row.id)).toEqual(own.sorted);
    const last = frames[frames.length - 1];
    const chosen = last.rows.filter((row) => row.state === 'chosen').map((row) => row.id);
    expect(chosen).toEqual(own.chosen);
    // The page's other form of the same rule agrees.
    expect(sorted(chosen)).toEqual(sorted(greedyBy(activities, 'finish')));
    expect(chosen).toHaveLength(3);
    expect(last.rows.every((row) => row.state !== 'wait')).toBe(true);
    // No two chosen activities overlap, and the line ends where the last one finishes.
    const taken = last.rows.filter((row) => row.state === 'chosen');
    for (let i = 1; i < taken.length; i++) expect(taken[i].start).toBeGreaterThanOrEqual(taken[i - 1].finish);
    expect(last.last).toBe(taken[taken.length - 1].finish);
    expect(last.last).toBe(own.steps[own.steps.length - 1].last);
  });

  it('fractional-knapsack: starts with an empty bag, and ends with it exactly full at the best value', () => {
    const frames = framesOf('fractional-knapsack', 'knapsack');
    const own = runFractional(nameItems(ITEMS.weights, ITEMS.values), CAPACITY);
    expect(frames[0].items.map((item) => item.id)).toEqual([0, 1, 2]);
    expect(frames[0].items.every((item) => item.taken === 0)).toBe(true);
    const last = frames[frames.length - 1];
    expect(last.items.map((item) => item.id)).toEqual(own.order);
    for (const item of last.items) expect(item.taken, item.name).toBe(own.taken[item.id]);
    expect(last.value).toBe(own.value);
    expect(last.value).toBe(23);
    // The bag is full, and only the last item taken is cut.
    expect(last.items.reduce((sum, item) => sum + item.taken, 0)).toBe(CAPACITY);
    expect(last.items.map((item) => item.taken < item.weight)).toEqual([false, false, true]);
    // What is in the bag never shrinks.
    for (let i = 1; i < frames.length; i++) expect(frames[i].value).toBeGreaterThanOrEqual(frames[i - 1].value);
  });

  it('job-scheduling: starts with no slots, and ends with the jobs in the slots the algorithm gave them', () => {
    const frames = framesOf('job-scheduling', 'jobs');
    const jobs = nameJobs(JOBS.deadlines, JOBS.profits);
    const own = runJobs(jobs);
    expect(frames[0].open).toBe(false);
    expect(frames[0].jobs.every((job) => job.state === 'wait' && job.slot === undefined)).toBe(true);
    const last = frames[frames.length - 1];
    expect(last.room).toBe(own.slots.length - 1);
    // Slot by slot, the same job the trace ends with.
    for (let t = 1; t < own.slots.length; t++) {
      expect(last.jobs.find((job) => job.slot === t)?.id ?? -1, `slot ${t}`).toBe(own.slots[t]);
    }
    expect(last.profit).toBe(own.profit);
    // Greedy is the best possible here: the brute force over every set of jobs agrees.
    expect(last.profit).toBe(bestProfit(jobs));
    expect(last.jobs.filter((job) => job.state === 'skipped').map((job) => job.name)).toEqual(['C']);
    // Every placed job meets its deadline.
    for (const job of last.jobs) if (job.slot !== undefined) expect(job.slot).toBeLessThanOrEqual(jobs[job.id].deadline);
    // The skipped job looked at both slots it could use before giving up.
    expect(frames.filter((frame) => frame.looking !== undefined && frame.jobs.some((job) => job.current && job.name === 'C')).map((frame) => frame.looking)).toEqual([2, 1]);
  });

  it('convex-hull: starts with loose points, and ends with the closed hull the scan returns', () => {
    const frames = framesOf('convex-hull', 'hull');
    const own = runHull(HULL_POINTS);
    expect(frames[0].lines).toEqual([]);
    expect(frames[0].stack).toEqual([]);
    const last = frames[frames.length - 1];
    expect(last.stack).toEqual(own.hull);
    expect(last.closed).toBe(true);
    expect(last.dots.filter((dot) => dot.tone === 'done').map((dot) => dot.id)).toEqual(sorted(own.hull));
    // The lines are the hull's edges, once round.
    expect(last.lines.map((line) => [line.a, line.b])).toEqual(own.hull.map((id, i) => [i === 0 ? own.hull[own.hull.length - 1] : own.hull[i - 1], id]).slice(1).concat([[own.hull[own.hull.length - 1], own.hull[0]]]));
    // It is a hull: every turn is to the left, and every point lies on or inside every edge.
    own.hull.forEach((id, i) => {
      const next = own.hull[(i + 1) % own.hull.length];
      for (const point of HULL_POINTS) expect(cross(HULL_POINTS[id], HULL_POINTS[next], point)).toBeGreaterThanOrEqual(0);
    });
    expect(own.hull).toHaveLength(5);
    // The inside point was put on the stack and taken off again, as the trace has it.
    const popped = own.steps.filter((step) => step.kind === 'pop').map((step) => step.popped);
    expect(popped).toEqual([1]);
    expect(frames.filter((frame) => frame.dots.some((dot) => dot.tone === 'move')).map((frame) => frame.dots.find((dot) => dot.tone === 'move')!.id)).toEqual(popped);
    expect(frames).toHaveLength(own.steps.length);
  });

  it('closest-pair: starts with loose points, and ends on the pair both methods find', () => {
    const frames = framesOf('closest-pair', 'closest');
    const own = runDivide(CLOSEST_POINTS);
    const brute = runBrute(CLOSEST_POINTS);
    expect(frames[0].best).toBeUndefined();
    expect(frames[0].lineX).toBeUndefined();
    expect(frames[0].dots.every((dot) => dot.tone === 'plain' && !dot.dim)).toBe(true);
    const last = frames[frames.length - 1];
    expect(sorted(last.best!)).toEqual(sorted(own.pair));
    expect(sorted(last.best!)).toEqual(sorted(brute.pair));
    expect(last.bestD2).toBe(own.d2);
    expect(last.bestD2).toBe(dist2(CLOSEST_POINTS[last.best![0]], CLOSEST_POINTS[last.best![1]]));
    expect(last.bestD2).toBe(136);
    expect(last.dots.filter((dot) => dot.tone === 'done').map((dot) => dot.id)).toEqual(sorted(own.pair));
    // The winning pair reaches across the dividing line: only the strip finds it.
    const lineX = frames.find((frame) => frame.lineX !== undefined)!.lineX!;
    const [p, q] = last.best!.map((id) => CLOSEST_POINTS[id].x);
    expect(Math.min(p, q)).toBeLessThan(lineX);
    expect(Math.max(p, q)).toBeGreaterThanOrEqual(lineX);
    // The strip is as wide as the best distance of the two halves, and the best only ever gets closer.
    const strip = frames.find((frame) => frame.reach !== undefined)!;
    expect(strip.reach! ** 2).toBeCloseTo(strip.bestD2!, 6);
    expect(strip.bestD2).toBeGreaterThan(own.d2);
  });
});
