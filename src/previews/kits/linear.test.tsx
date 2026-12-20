import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { RING_SLOTS, ringValues, runCircularQueue } from '../../packs/linear/logic/circularQueue';
import { DEQUE_CAPACITY, dequeValues, runDeque } from '../../packs/linear/logic/deque';
import { readBothWays, runDll } from '../../packs/linear/logic/dll';
import { START_CAPACITY, runDynamicArray, type Slot } from '../../packs/linear/logic/dynamicArray';
import { lruKeys, runLru } from '../../packs/linear/logic/lru';
import { levelValues, runSkipList } from '../../packs/linear/logic/skipList';
import type { Cell } from '../../structures/types';
import { MAX_FRAMES } from '../index';
import { LRU_PLACES, OPS, ids, kit, type LinearFrame } from './linear';

const framesOf = <K extends LinearFrame['kind']>(id: string, kind: K) => {
  const frames = kit.frames(id) as LinearFrame[];
  for (const frame of frames) expect(frame.kind).toBe(kind);
  return frames as Extract<LinearFrame, { kind: K }>[];
};
const last = <T,>(items: T[]) => items[items.length - 1];
/** The number at the end of what an operation gave back, for example 7 from "popBack returns 7". */
const number = (result: string | undefined) => Number(result!.match(/\d+$/)![0]);
const slotValues = (cells: Slot[]) => cells.map((cell) => cell?.value);
const present = (cells: (Cell | undefined)[]) => cells.filter((cell): cell is Cell => cell !== undefined);

describe('the linear kit', () => {
  it('draws the six linear structures and nothing else', () => {
    expect(ids).toEqual(['dynamic-array', 'doubly-linked-list', 'deque', 'circular-queue', 'lru-cache', 'skip-list']);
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

  it.each(ids)('%s: the same frames every time', (id) => {
    expect(kit.frames(id)).toEqual(kit.frames(id));
  });

  it.each(ids)('%s: every frame draws something different from the one before it', (id) => {
    const drawn = kit.frames(id)!.map((frame) => renderToString(<kit.Picture frame={frame} />));
    for (let i = 1; i < drawn.length; i++) expect(drawn[i]).not.toBe(drawn[i - 1]);
  });
});

describe('the pictures come from the structures\' own steps', () => {
  it('dynamic array: starts as two empty slots, is copied into an array twice the size, and ends as the array itself does', () => {
    const frames = framesOf('dynamic-array', 'array');
    const own = last(runDynamicArray(OPS.array)).state;
    expect(frames[0].upper!.slots).toHaveLength(START_CAPACITY);
    expect(slotValues(frames[0].upper!.slots)).toEqual([undefined, undefined]);
    expect(frames[0].lower).toBeUndefined();
    // The end: only the bigger array, holding what the array's own run holds.
    const end = last(frames);
    expect(end.upper).toBeUndefined();
    expect(end.lower).toHaveLength(own.slots.length);
    expect(end.lower).toHaveLength(2 * START_CAPACITY);
    expect(slotValues(end.lower!)).toEqual(slotValues(own.slots));
    expect(slotValues(end.lower!)).toEqual([3, 7, 5, undefined]);
    expect(end.lower!.filter(Boolean)).toHaveLength(own.size);
    // In between, both arrays show, and the values copied across are the ones the old array held.
    const resizing = frames.filter((frame) => frame.upper && frame.lower);
    expect(resizing).toHaveLength(own.copies + 2);
    const freed = last(resizing);
    expect(freed.upper!.freed).toBe(true);
    expect(slotValues(freed.lower!).slice(0, own.copies)).toEqual(slotValues(freed.upper!.slots));
    // The third append is the dear one: one write and two copies.
    expect(own.costs).toEqual([1, 1, 3]);
  });

  it('doubly linked list: starts empty and ends reading the same forwards and backwards as the list itself', () => {
    const frames = framesOf('doubly-linked-list', 'dll');
    const own = last(runDll(OPS.dll)).state;
    expect(frames[0].nodes).toEqual([]);
    expect(frames[0].head).toBeNull();
    const end = last(frames);
    const read = readBothWays({ ...end, columns: end.room });
    expect(read).toEqual(readBothWays(own));
    expect(read.forwards).toEqual([5, 3, 7]);
    expect(read.backwards).toEqual([7, 3, 5]);
    // Drawn left to right in the order the next pointers give, with head first and tail last.
    expect(end.nodes.map((node) => node.value)).toEqual(read.forwards);
    expect(end.head).toBe(end.nodes[0].id);
    expect(end.tail).toBe(last(end.nodes).id);
    expect(end.room).toBe(own.columns);
    // The list only grows in this run.
    for (let i = 1; i < frames.length; i++) expect(frames[i].nodes.length).toBeGreaterThanOrEqual(frames[i - 1].nodes.length);
  });

  it('deque: starts empty, wraps at the front, and ends with what the deque itself holds after its pop', () => {
    const frames = framesOf('deque', 'deque');
    const steps = runDeque(OPS.deque);
    const own = last(steps).state;
    expect(frames).toHaveLength(steps.length + 1);
    expect(present(frames[0].slots)).toEqual([]);
    expect(frames[0].slots).toHaveLength(DEQUE_CAPACITY);
    const end = last(frames);
    expect([end.front, end.back]).toEqual([own.front, own.back]);
    // Read from front to back, the way the deque's user sees it.
    const kept = dequeValues({ ...own, slots: end.slots }).map((cell) => cell.value);
    expect(kept).toEqual(dequeValues(own).map((cell) => cell.value));
    expect(kept).toEqual([3, 5]);
    // The value still showing in pink is the one popBack returned.
    const gone = present(end.slots).filter((cell) => cell.state === 'removed');
    expect(gone.map((cell) => cell.value)).toEqual([number(last(steps).result)]);
    expect(gone.map((cell) => cell.value)).toEqual([7]);
    // pushFront moved front back from slot 0 to the last slot.
    expect(end.front).toBe(DEQUE_CAPACITY - 1);
    expect(end.slots[DEQUE_CAPACITY - 1]!.value).toBe(3);
  });

  it('circular queue: starts as an empty ring and ends with the oldest value gone and both pointers moved on', () => {
    const frames = framesOf('circular-queue', 'ring');
    const steps = runCircularQueue(OPS.ring);
    const own = last(steps).state;
    // Steps that only test for room or emptiness draw like the step before them and are left out.
    expect(frames.length).toBeLessThanOrEqual(steps.length);
    expect(frames[0].slots).toHaveLength(RING_SLOTS);
    expect(present(frames[0].slots)).toEqual([]);
    expect(frames[0].front).toBe(frames[0].rear);
    const end = last(frames);
    expect([end.front, end.rear]).toEqual([own.front, own.rear]);
    expect([end.front, end.rear]).toEqual([1, 2]);
    expect(ringValues({ ...own, slots: end.slots })).toEqual(ringValues(own));
    expect(ringValues({ ...own, slots: end.slots })).toEqual([7]);
    // The value still showing in pink is the one dequeue returned: the first one in.
    const gone = present(end.slots).filter((cell) => cell.state === 'removed');
    expect(gone.map((cell) => cell.value)).toEqual([number(last(steps).result)]);
    expect(gone.map((cell) => cell.value)).toEqual([3]);
  });

  it('LRU cache: starts empty, throws out the key that was not used, and ends in the cache\'s own order', () => {
    const frames = framesOf('lru-cache', 'lru');
    const own = last(runLru(OPS.lru, LRU_PLACES)).state;
    expect(frames[0].order).toEqual([]);
    expect(frames[0].out).toBeUndefined();
    const end = last(frames);
    const keys = [...end.order].sort((a, b) => a.slot - b.slot).map((node) => node.key);
    expect(keys).toEqual(lruKeys(own));
    // Most recently used first: 3 was just put, 1 was used by the get, and 2 is gone.
    expect(keys).toEqual([3, 1]);
    expect(end.out).toBeUndefined();
    expect(own.evictions).toBe(1);
    // The one frame with a pink node is the eviction, and the node is key 2.
    const thrownOut = frames.filter((frame) => frame.out?.state === 'removed').map((frame) => frame.out!.key);
    expect(thrownOut).toEqual([2]);
    // The cache never shows more nodes than it has places, plus the one outside the list.
    for (const frame of frames) {
      expect(frame.capacity).toBe(LRU_PLACES);
      expect(frame.order.length).toBeLessThanOrEqual(LRU_PLACES);
      for (const node of frame.order) expect(node.slot).toBeLessThanOrEqual(LRU_PLACES);
    }
  });

  it('skip list: shows the search from the top of head to the value, over the towers the list itself built', () => {
    const frames = framesOf('skip-list', 'skip');
    const steps = runSkipList(OPS.skip);
    const search = steps.filter((step) => step.op === OPS.skip.length - 1);
    const own = last(steps).state;
    const target = last(OPS.skip).value!;
    expect(frames.length).toBeLessThanOrEqual(search.length);
    // The first frame: the finished list, with the walk on the top level of head and nothing else visited.
    expect(frames[0].cur).toEqual({ at: 'head', level: 3 });
    expect(frames[0].trail).toEqual([{ at: 'head', level: 3 }]);
    expect(frames[0].towers.every((tower) => tower.state === 'idle')).toBe(true);
    // The towers are the same in every frame, and are the ones the run ends with.
    for (const frame of frames) expect(frame.towers.map((tower) => [tower.value, tower.height])).toEqual(own.towers.map((tower) => [tower.value, tower.height]));
    const end = last(frames);
    expect(end.columns).toBe(own.columns);
    // Each level's pointers, followed from head, give that level's values in order.
    for (let level = 0; level < 4; level++) expect(levelValues({ ...own, ...end, checks: own.checks }, level)).toEqual(levelValues(own, level));
    expect(levelValues({ ...own, ...end, checks: own.checks }, 0)).toEqual([1, 3, 5, 7, 9]);
    expect(levelValues({ ...own, ...end, checks: own.checks }, 2)).toEqual([3, 7]);
    // The search ends on the value it was looking for, marked found, as the list's own answer says.
    expect(last(steps).result).toBe(`search ${target}: found`);
    const found = end.towers.filter((tower) => tower.state === 'found');
    expect(found.map((tower) => tower.value)).toEqual([target]);
    expect(end.cur).toEqual({ at: found[0].id, level: 0 });
    // The walk took the express lane: it never stood on 1 or 5.
    const visited = new Set(end.trail.map((cell) => cell.at));
    const idOf = (value: number) => end.towers.find((tower) => tower.value === value)!.id;
    expect(visited.has(idOf(3))).toBe(true);
    expect(visited.has(idOf(7))).toBe(true);
    expect(visited.has(idOf(1))).toBe(false);
    expect(visited.has(idOf(5))).toBe(false);
  });
});
