import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { runAvl } from '../../packs/balanced/logic/avl';
import { bTreeKeys, bTreeText, runBTree } from '../../packs/balanced/logic/bTree';
import { checkRules, runRedBlack } from '../../packs/balanced/logic/redBlack';
import { inOrderValues, type TreePicture } from '../../packs/balanced/logic/tree';
import { MAX_FRAMES } from '../index';
import { INPUTS, NODE_REACH, ids, kit, type BTreeFrame, type BinaryFrame } from './balanced';

const inserts = (id: string) => INPUTS[id].map((value) => ({ name: 'insert', value }));
/** The text a learner can read in a rendered picture: everything outside the tags. */
const textOf = (html: string) => html.replace(/<[^>]*>/g, '');

describe('the balanced tree previews draw', () => {
  it('covers the three balanced trees', () => {
    expect(ids).toEqual(['avl-tree', 'red-black-tree', 'b-tree']);
  });

  it.each(ids)('%s: a short run that draws without an error', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      expect(textOf(html).length).toBeLessThanOrEqual(16);
    }
    // The run is the same every time it is asked for.
    expect(kit.frames(id)).toEqual(frames);
  });

  it('answers only for its own topics', () => {
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it.each(ids)('%s: everything stays inside the picture', (id) => {
    for (const frame of kit.frames(id)! as (BinaryFrame | BTreeFrame)[]) {
      if (frame.kind === 'b-tree') {
        for (const node of frame.nodes) {
          expect(node.x).toBeGreaterThanOrEqual(6);
          expect(node.x + node.width).toBeLessThanOrEqual(74);
          expect(node.y).toBeGreaterThanOrEqual(6);
          expect(node.y + 12).toBeLessThanOrEqual(50);
        }
      } else {
        for (const dot of frame.dots) {
          expect(dot.x - NODE_REACH).toBeGreaterThanOrEqual(6);
          expect(dot.x + NODE_REACH).toBeLessThanOrEqual(74);
          expect(dot.y - NODE_REACH).toBeGreaterThanOrEqual(6);
          expect(dot.y + NODE_REACH).toBeLessThanOrEqual(50);
        }
        // No two circles touch, rings included.
        for (const a of frame.dots) for (const b of frame.dots) if (a.id < b.id) expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThan(2 * NODE_REACH);
      }
    }
  });
});

/** The tree a frame draws, written as "value(left)(right)" from the root, with "-" for an empty side. */
function drawnTree(frame: BinaryFrame): string {
  const write = (id: number | undefined): string => {
    const dot = frame.dots.find((one) => one.id === id);
    if (!dot) return '-';
    const children = frame.dots.filter((one) => one.parent === dot.id);
    const left = children.find((one) => one.value < dot.value);
    const right = children.find((one) => one.value > dot.value);
    return `${dot.value}${dot.red === undefined ? '' : dot.red ? 'r' : 'b'}(${write(left?.id)})(${write(right?.id)})`;
  };
  return write(frame.root);
}

/** The same, read from a step of the tree's own run. */
function stepTree(state: TreePicture): string {
  const write = (id: number | undefined): string => {
    const node = state.nodes.find((one) => one.id === id);
    if (!node) return '-';
    return `${node.value}${node.colour === undefined ? '' : node.colour === 'red' ? 'r' : 'b'}(${write(node.left)})(${write(node.right)})`;
  };
  return write(state.root);
}

describe('the previews come from the trees\' own steps', () => {
  it('avl-tree ends as the balanced tree its own run ends with, after the same two rotations', () => {
    const frames = kit.frames('avl-tree')! as BinaryFrame[];
    const steps = runAvl(inserts('avl-tree'));
    const final = steps[steps.length - 1].state;
    const last = frames[frames.length - 1];
    expect(drawnTree(last)).toBe(stepTree(final));
    expect(drawnTree(last)).toBe('2(1(-)(-))(4(3(-)(-))(5(-)(-)))');
    expect(last.rotations).toBe(final.rotations);
    expect(last.rotations).toBe(2);
    // Left to right the circles read in order, as the tree's own in-order walk does.
    expect([...last.dots].sort((a, b) => a.x - b.x).map((dot) => dot.value)).toEqual(inOrderValues(final));
    // The run starts with the first value alone, and a node goes red when it is out of balance.
    expect(frames[0].dots.map((dot) => dot.value)).toEqual([1]);
    expect(frames.some((frame) => frame.dots.some((dot) => dot.tone === 'danger'))).toBe(true);
    // Every frame is a tree that some step of the run really shows.
    const seen = new Set(steps.map((step) => stepTree(step.state)));
    for (const frame of frames) expect(seen.has(drawnTree(frame)), drawnTree(frame)).toBe(true);
  });

  it('red-black-tree ends with the shape and the colours its own run ends with', () => {
    const frames = kit.frames('red-black-tree')! as BinaryFrame[];
    const steps = runRedBlack(inserts('red-black-tree'));
    const final = steps[steps.length - 1].state;
    const last = frames[frames.length - 1];
    expect(drawnTree(last)).toBe(stepTree(final));
    expect(drawnTree(last)).toBe('2b(1b(-)(-))(3b(-)(4r(-)(-)))');
    expect(last.rotations).toBe(final.rotations);
    expect(last.dots.filter((dot) => dot.red).map((dot) => dot.value)).toEqual(final.nodes.filter((node) => node.colour === 'red').map((node) => node.value));
    // The finished tree keeps every red-black rule.
    expect(checkRules(final)).toEqual({ rootBlack: true, noRedRed: true, blackHeight: 2 });
    expect([...last.dots].sort((a, b) => a.x - b.x).map((dot) => dot.value)).toEqual(inOrderValues(final));
    // A red node is drawn red and a black one is not.
    for (const frame of frames) for (const dot of frame.dots) expect(dot.tone === 'danger').toBe(dot.red);
    const seen = new Set(steps.map((step) => stepTree(step.state)));
    for (const frame of frames) expect(seen.has(drawnTree(frame)), drawnTree(frame)).toBe(true);
  });

  it('b-tree ends with the nodes and keys its own run ends with, after the same two splits', () => {
    const frames = kit.frames('b-tree')! as BTreeFrame[];
    const steps = runBTree(inserts('b-tree'));
    const final = steps[steps.length - 1].state;
    const last = frames[frames.length - 1];
    // Node by node, the keys drawn are the keys the run's last step holds, in the same order.
    const drawn = Object.fromEntries(last.nodes.map((node) => [node.id, last.keys.filter((key) => key.node === node.id).sort((a, b) => a.at - b.at).map((key) => key.value)]));
    expect(drawn).toEqual(Object.fromEntries(final.nodes.map((node) => [node.id, node.keys])));
    expect(last.root).toBe(final.root);
    expect(drawn[last.root]).toEqual([2, 4]);
    expect(bTreeText(final)).toBe('2,4(1)(3)(5,6)');
    expect(last.keys.map((key) => key.value)).toEqual(bTreeKeys(final));
    expect(last.splits).toBe(final.splits);
    expect(last.splits).toBe(2);
    expect(last.edges.map((edge) => edge.child).sort()).toEqual([...final.nodes.find((node) => node.id === final.root)!.children].sort());
    // It starts as one empty node, and a key is a box of its own that never disappears once it is in.
    expect(frames[0].keys).toEqual([]);
    expect(frames[0].nodes).toHaveLength(1);
    for (let i = 1; i < frames.length; i++) expect(frames[i].keys.length).toBeGreaterThanOrEqual(frames[i - 1].keys.length);
    // Within a node the keys stand left to right in order and do not overlap; the root is above the leaves.
    for (const frame of frames) {
      for (const node of frame.nodes) {
        const inside = frame.keys.filter((key) => key.node === node.id).sort((a, b) => a.at - b.at);
        for (let i = 1; i < inside.length; i++) expect(inside[i].x - inside[i - 1].x).toBeGreaterThanOrEqual(7);
      }
      const outlines = [...frame.nodes].sort((a, b) => a.x - b.x);
      for (let i = 1; i < outlines.length; i++) if (outlines[i].y === outlines[i - 1].y) expect(outlines[i].x).toBeGreaterThanOrEqual(outlines[i - 1].x + outlines[i - 1].width);
    }
  });
});
