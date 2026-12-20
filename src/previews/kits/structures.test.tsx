import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { linkedList } from '../../structures/linkedList';
import { minHeap } from '../../structures/minHeap';
import { queue } from '../../structures/queue';
import { stack } from '../../structures/stack';
import { parseOps, type Cell, type Structure } from '../../structures/types';
import { MAX_FRAMES } from '../index';
import { OPS, ids, kit, type StructuresFrame } from './structures';

/** Carries out the operations with the structure itself, apart from the kit. */
const play = (structure: Structure, text: string) => structure.run(parseOps(text, structure.operations).ops!);
/** What the operations gave back, in order. */
const results = (structure: Structure, text: string) =>
  play(structure, text)
    .map((step) => step.result)
    .filter((result): result is string => result !== undefined);
const number = (result: string) => Number(result.match(/\d+$/)![0]);

const framesOf = <K extends StructuresFrame['kind']>(id: string, kind: K) => {
  const frames = kit.frames(id) as StructuresFrame[];
  for (const frame of frames) expect(frame.kind).toBe(kind);
  return frames as Extract<StructuresFrame, { kind: K }>[];
};
const present = (cells: (Cell | undefined)[]) => cells.filter((cell): cell is Cell => cell !== undefined);
const kept = (cells: (Cell | undefined)[]) => present(cells).filter((cell) => cell.state !== 'removed');
const values = (cells: Cell[]) => cells.map((cell) => cell.value);

describe('the structures kit', () => {
  it('draws the four structures and nothing else', () => {
    expect(ids).toEqual(['stack', 'queue', 'linked-list', 'min-heap']);
    expect([stack.id, queue.id, linkedList.id, minHeap.id]).toEqual(ids);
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

describe('the pictures come from the structures\' own steps', () => {
  it('stack: starts empty, and ends with what the stack itself has left after its pops', () => {
    const frames = framesOf('stack', 'stack');
    expect(present(frames[0].slots)).toEqual([]);
    const last = frames[frames.length - 1];
    // Newest first: the stack's own answers.
    const popped = results(stack, OPS.stack).map(number);
    expect(popped).toEqual([5, 7]);
    // The value still showing in pink is the one the last pop returned.
    expect(values(present(last.slots).filter((cell) => cell.state === 'removed'))).toEqual([popped[popped.length - 1]]);
    // What is left is what was pushed and not popped, bottom first.
    expect(values(kept(last.slots))).toEqual([3]);
    const own = play(stack, OPS.stack).at(-1)!.state as { slots: (Cell | undefined)[]; top: number };
    expect(values(kept(last.slots))).toEqual(values(kept(own.slots)));
    expect(kept(last.slots)).toHaveLength(own.top + 1);
    // The preview shows only the lowest slots: nothing the stack holds may be cut off.
    expect(present(own.slots).length).toBe(present(last.slots).length);
  });

  it('queue: starts empty, and ends with the first value gone and front and rear where the queue has them', () => {
    const frames = framesOf('queue', 'queue');
    expect(present(frames[0].slots)).toEqual([]);
    expect([frames[0].front, frames[0].rear]).toEqual([0, 0]);
    const last = frames[frames.length - 1];
    const left = results(queue, OPS.queue).map(number);
    expect(left).toEqual([3]);
    expect(values(present(last.slots).filter((cell) => cell.state === 'removed'))).toEqual(left);
    expect(values(kept(last.slots))).toEqual([7, 5]);
    const own = play(queue, OPS.queue).at(-1)!.state as { front: number; rear: number; size: number };
    expect([last.front, last.rear]).toEqual([own.front, own.rear]);
    expect(kept(last.slots)).toHaveLength(own.size);
    // The next value to leave is the one "f" points at: ask the queue itself.
    expect(last.slots[last.front]?.value).toBe(number(results(queue, `${OPS.queue}, peek`).at(-1)!));
  });

  it('linked-list: starts empty, and ends with the removed node out of the chain', () => {
    const frames = framesOf('linked-list', 'list');
    expect(frames[0].nodes).toEqual([]);
    const last = frames[frames.length - 1];
    expect(results(linkedList, OPS.list).at(-1)).toBe('remove 7: removed');
    expect(values(last.nodes.filter((node) => node.state === 'removed'))).toEqual([7]);
    expect(values(kept(last.nodes))).toEqual([5, 3]);
    // One more step of the list itself shows the same chain, without the removed node.
    const after = play(linkedList, `${OPS.list}, search 7`).at(-1)!;
    expect(after.result).toBe('search 7: not found');
    expect(values((after.state as { nodes: Cell[] }).nodes)).toEqual(values(kept(last.nodes)));
    // Every frame has room for all its nodes.
    for (const frame of frames) expect(frame.nodes.length).toBeLessThanOrEqual(frame.room);
  });

  it('min-heap: starts with the first value, and ends with the smallest value at the root and every parent no larger than its children', () => {
    const frames = framesOf('min-heap', 'heap');
    const steps = play(minHeap, OPS.heap).map((step) => (step.state as { items: Cell[] }).items);
    expect(frames[0].items).toEqual(steps[0]);
    // Every frame is one of the heap's own steps, in order.
    let from = 0;
    for (const frame of frames) {
      const at = steps.findIndex((items, i) => i >= from && JSON.stringify(items) === JSON.stringify(frame.items));
      expect(at).toBeGreaterThanOrEqual(from);
      from = at + 1;
    }
    // Both comparisons the last value makes on its way up are kept, as the heap's own notes count them.
    const climbs = play(minHeap, OPS.heap).filter((step) => /^1 is smaller than its parent/.test(step.note)).length;
    expect(climbs).toBe(2);
    const compared = frames.filter((frame) => frame.items.some((cell) => cell.value === 1 && cell.state === 'active'));
    expect(compared).toHaveLength(climbs);
    const last = frames[frames.length - 1].items;
    // The heap's own answer for the smallest value.
    expect(last[0].value).toBe(number(results(minHeap, `${OPS.heap}, peek`).at(-1)!));
    expect(last[0].value).toBe(1);
    expect(values(last)).toEqual(values((play(minHeap, OPS.heap).at(-1)!.state as { items: Cell[] }).items));
    expect([...values(last)].sort((a, b) => a - b)).toEqual([1, 3, 5, 8]);
    last.forEach((cell, i) => {
      if (i > 0) expect(last[Math.floor((i - 1) / 2)].value).toBeLessThanOrEqual(cell.value);
    });
    // The heap only ever grows in this run.
    for (let i = 1; i < frames.length; i++) expect(frames[i].items.length).toBeGreaterThanOrEqual(frames[i - 1].items.length);
  });
});
