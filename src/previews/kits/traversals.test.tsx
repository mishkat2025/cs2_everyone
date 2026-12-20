import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { bfs, dfs, parseGraph, type Traversal } from '../../graphs/traversals';
import { MAX_FRAMES } from '../index';
import { EDGES, START, ids, kit, type TraversalsFrame } from './traversals';

/** The walk run by the topic itself, apart from the kit. */
const run = (traversal: Traversal) => traversal.run(parseGraph(EDGES).graph!, START);
const framesOf = (id: string) => kit.frames(id) as TraversalsFrame[];
const toned = (frame: TraversalsFrame, tone: string) => frame.nodes.filter((node) => node.tone === tone).map((node) => node.name);

describe('the traversals kit', () => {
  it('draws the two graph walks and nothing else', () => {
    expect(ids).toEqual(['bfs', 'dfs']);
    expect([bfs.id, dfs.id]).toEqual(ids);
    expect(kit.frames('no-such-topic')).toBeUndefined();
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
});

describe('the pictures come from the walks\' own steps', () => {
  it.each([bfs, dfs])('$id starts with nothing visited and ends with the walk\'s own order and tree', (traversal) => {
    const steps = run(traversal);
    const answer = steps[steps.length - 1];
    const frames = framesOf(traversal.id);

    const first = frames[0];
    expect(first.order).toEqual([]);
    expect(first.waiting).toEqual([START]);
    expect(toned(first, 'plain')).toEqual([START]);
    expect(first.edges.every((edge) => edge.tone === 'idle')).toBe(true);

    const last = frames[frames.length - 1];
    expect(last.order).toEqual(answer.order);
    expect(last.order).toHaveLength(6);
    expect(last.waiting).toEqual([]);
    expect(toned(last, 'done').sort()).toEqual([...answer.order].sort());
    // The green edges are the ones the walk used to reach each node.
    const used = last.edges.filter((edge) => edge.tone === 'done').map((edge) => [edge.a, edge.b].sort().join(''));
    expect(used.sort()).toEqual(answer.tree.map((edge) => [...edge].sort().join('')).sort());
    expect(used).toHaveLength(5);
  });

  it.each([bfs, dfs])('$id visits one more node in every frame, in the walk\'s own order', (traversal) => {
    const steps = run(traversal);
    const order = steps[steps.length - 1].order;
    const frames = framesOf(traversal.id);
    expect(frames).toHaveLength(order.length + 1);
    frames.forEach((frame, i) => {
      expect(frame.order).toEqual(order.slice(0, i));
      // Every frame is a step of the run, with that step's queue or stack.
      expect(steps.some((step) => step.order.join() === frame.order.join() && step.frontier.join() === frame.waiting.join())).toBe(true);
      // The same six nodes and six edges every time, so the colours can fade.
      expect(frame.nodes.map((node) => node.name)).toEqual(['A', 'B', 'C', 'D', 'E', 'F']);
      expect(frame.edges).toHaveLength(6);
    });
  });

  it('the two walks go different ways round the same graph', () => {
    const last = (id: string) => framesOf(id).at(-1)!.order.join(' ');
    expect(last('bfs')).toBe('A B C D E F');
    expect(last('dfs')).toBe('A B D F E C');
    // After the first node, both have its two neighbours waiting; after the second they differ.
    expect(toned(framesOf('bfs')[2], 'plain')).toEqual(['C', 'D']);
    expect(toned(framesOf('dfs')[2], 'plain')).toEqual(['C', 'D']);
    expect(toned(framesOf('bfs')[3], 'done')).toEqual(['A', 'B']);
    expect(toned(framesOf('bfs')[3], 'look')).toEqual(['C']);
    expect(toned(framesOf('dfs')[3], 'look')).toEqual(['D']);
  });
});
