// Tests for the balanced trees pack. Each tree is checked against textbook
// examples and against the answers its own code samples give (the samples
// were compiled and run in Python, Java, C++ and C outside the repository, on
// the same operation lists, and all four agreed). Long random runs then check
// the search-tree order and each tree's own rules after every operation, and
// compare the contents with a plain sorted set.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LANGUAGES, parseCode, type Language } from '../../dsa/code';
import { parseOps, type Op, type Step, type Structure } from '../../structures/types';
import { structures, topics } from './index';
import { runAvl } from './logic/avl';
import { MAX_KEYS, bTreeKeys, bTreeText, runBTree, type BState } from './logic/bTree';
import { checkRules, runRedBlack } from './logic/redBlack';
import { inOrderValues, type PicNode, type TreePicture } from './logic/tree';

/** The ids this pack must provide, in sidebar order. */
const EXPECTED_IDS = ['avl-tree', 'red-black-tree', 'b-tree'];

/** Reads "insert 5,delete 3" into operations, without the 24-operation limit of the page. */
const ops = (text: string): Op[] =>
  text.split(',').map((part) => {
    const [name, value] = part.trim().split(/\s+/);
    return { name, value: Number(value) };
  });

/** The last step of every operation: the picture once that operation has finished. */
function afterEachOp<S>(steps: Step<S>[]): Step<S>[] {
  const last = new Map<number, Step<S>>();
  for (const step of steps) last.set(step.op, step);
  return [...last.values()];
}

/** What the operations gave back, one entry per operation that returned something. */
function results<S>(steps: Step<S>[]): string[] {
  const latest = new Map<number, string>();
  for (const step of steps) if (step.result) latest.set(step.op, step.result);
  return [...latest.values()];
}

/** A pseudo-random number generator with a seed, so a failing run can be repeated. */
function random(seed: number) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 2 ** 32;
  };
}

/** A random list of operations, mostly inserts, with values from a small range so that deletes and searches hit. */
function randomOps(seed: number, count: number, names: string[], top: number): Op[] {
  const next = random(seed);
  return Array.from({ length: count }, () => {
    const roll = next();
    const name = names.length === 2 ? (roll < 0.75 ? names[0] : names[1]) : roll < 0.55 ? names[0] : roll < 0.85 ? names[1] : names[2];
    return { name, value: 1 + Math.floor(next() * top) };
  });
}

/** Carries out the operations on a plain set: what the tree should hold, and what each search should say. */
function model(list: Op[]) {
  const set = new Set<number>();
  const states: number[][] = [];
  const found: string[] = [];
  for (const op of list) {
    if (op.name === 'insert') set.add(op.value!);
    else if (op.name === 'delete') set.delete(op.value!);
    else found.push(`search ${op.value}: ${set.has(op.value!) ? 'found' : 'not found'}`);
    states.push([...set].sort((a, b) => a - b));
  }
  return { states, found };
}

/* ---------- Binary tree helpers ---------- */

function nodeMap(picture: TreePicture) {
  return new Map(picture.nodes.map((node) => [node.id, node]));
}

/** Height of every subtree, worked out from the shape alone. A leaf has height 1. */
function heights(picture: TreePicture): Map<number, number> {
  const byId = nodeMap(picture);
  const out = new Map<number, number>();
  const walk = (id: number | undefined): number => {
    if (id === undefined) return 0;
    const node = byId.get(id)!;
    const h = 1 + Math.max(walk(node.left), walk(node.right));
    out.set(id, h);
    return h;
  };
  walk(picture.root);
  return out;
}

/** "key:height" in pre-order, the way the code samples print a tree. */
function preorder(picture: TreePicture): string {
  const byId = nodeMap(picture);
  const h = heights(picture);
  const out: string[] = [];
  const walk = (id: number | undefined) => {
    if (id === undefined) return;
    const node = byId.get(id)!;
    out.push(`${node.value}:${h.get(id)}`);
    walk(node.left);
    walk(node.right);
  };
  walk(picture.root);
  return out.join(' ');
}

/** Every node is reachable from the root exactly once: no node is lost and none has two parents. */
function expectProperTree(picture: TreePicture) {
  const byId = nodeMap(picture);
  const seen = new Set<number>();
  const walk = (id: number | undefined) => {
    if (id === undefined) return;
    expect(seen.has(id), `node ${id} is reached twice`).toBe(false);
    seen.add(id);
    expect(byId.has(id), `node ${id} is missing`).toBe(true);
    walk(byId.get(id)!.left);
    walk(byId.get(id)!.right);
  };
  walk(picture.root);
  expect(seen.size).toBe(picture.nodes.length);
}

/** The small text under an AVL node, read back: "h3 b+1" gives height 3 and balance +1. */
function readSub(node: PicNode) {
  const match = node.sub!.match(/^h(\d+) b([+−]?)(\d+)$/)!;
  return { height: Number(match[1]), balance: (match[2] === '−' ? -1 : 1) * Number(match[3]) };
}

/* ---------- AVL tree ---------- */

// [operations, what the code samples print]: the tree in pre-order as key:height, then one digit per search.
const AVL_CASES: [string, string][] = [
  // Weiss, Data Structures and Algorithm Analysis, the AVL insertion example: 3 2 1 4 5 6 7 16 15 ... 8 9.
  ['insert 3,insert 2,insert 1,insert 4,insert 5,insert 6,insert 7,insert 16,insert 15,insert 14,insert 13,insert 12,insert 11,insert 10,insert 8,insert 9', '7:5 4:3 2:2 1:1 3:1 6:2 5:1 13:4 11:3 9:2 8:1 10:1 12:1 15:2 14:1 16:1|'],
  ['insert 30,insert 20,insert 10,insert 40,insert 50,insert 25,insert 22,insert 23,delete 50,search 22', '23:3 20:2 10:1 22:1 30:2 25:1 40:1|1'],
  ['insert 30,insert 20,insert 10', '20:2 10:1 30:1|'],
  ['insert 10,insert 20,insert 30', '20:2 10:1 30:1|'],
  ['insert 30,insert 10,insert 20', '20:2 10:1 30:1|'],
  ['insert 10,insert 30,insert 20', '20:2 10:1 30:1|'],
  ['insert 1,insert 2,insert 3,insert 4,insert 5,insert 6,insert 7', '4:3 2:2 1:1 3:1 6:2 5:1 7:1|'],
  ['insert 50,insert 30,insert 70,insert 20,insert 40,insert 60,insert 80,insert 65,delete 50', '60:3 30:2 20:1 40:1 70:2 65:1 80:1|'],
  ['delete 28,search 27,search 13,insert 30,insert 16,delete 3,insert 26,delete 14,search 9,search 21,insert 9,insert 28,insert 9,search 15,insert 18,insert 30,insert 5,insert 23,insert 4,search 9,insert 7,search 21', '16:4 5:3 4:1 9:2 7:1 26:3 18:2 23:1 30:2 28:1|0000010'],
  ['insert 17,delete 9,insert 1,search 2,insert 24,insert 7,insert 8,search 4,delete 21,insert 16,insert 29,insert 17,insert 7,search 11,insert 29,delete 21,insert 12,search 27,insert 3,delete 29,insert 6,insert 22,delete 28,insert 10', '8:4 3:3 1:1 7:2 6:1 17:3 12:2 10:1 16:1 24:2 22:1|0000'],
  ['insert 11,insert 15,insert 5,insert 6,insert 6,delete 7,search 13,delete 7,search 9,insert 12,insert 15,delete 8,delete 3,delete 5,insert 15,search 3,insert 7,insert 5,insert 12,search 5,insert 4,insert 9', '11:4 6:3 5:2 4:1 7:2 9:1 15:2 12:1|0001'],
  ['delete 24,insert 17,insert 16,insert 16,insert 57,search 13,insert 26,insert 16,insert 15,delete 7,delete 3,insert 31,search 15,delete 59,insert 57,insert 8,insert 39,search 38,insert 5,insert 56,insert 39,insert 50,delete 1', '17:4 15:3 8:2 5:1 16:1 39:3 31:2 26:1 56:2 50:1 57:1|010'],
  ['insert 2,insert 28,search 25,delete 27,delete 21,insert 4,insert 26,delete 7,insert 11,insert 1,insert 30,insert 23,delete 30,insert 20,insert 28,insert 24,insert 14,insert 17,delete 12,insert 2', '14:4 4:3 2:2 1:1 11:1 23:3 20:2 17:1 26:2 24:1 28:1|0'],
  ['insert 12,insert 9,search 13,search 8,insert 3,search 2,delete 11,insert 11,delete 4,delete 3,insert 11,delete 13,delete 8,search 13,insert 3,delete 8,insert 14,insert 12,insert 5,search 11,insert 1', '11:4 5:3 3:2 1:1 9:1 12:2 14:1|00001'],
  ['insert 4,insert 25,insert 4,insert 19,insert 28,delete 28,delete 4,insert 15,delete 10,delete 10,insert 17,delete 13,delete 1,delete 28,search 13,insert 6,insert 26,insert 19,insert 8,insert 30,insert 27,delete 8', '19:4 15:2 6:1 17:1 26:3 25:1 30:2 27:1|0'],
  ['insert 29,insert 11,delete 17,search 14,delete 17,insert 17,insert 29,insert 6,insert 19,delete 12,delete 21,delete 2,delete 1,delete 10,delete 18,insert 10,insert 4,delete 22,insert 6,insert 18,delete 28,delete 18,insert 5,delete 14', '17:4 10:3 5:2 4:1 6:1 11:1 19:2 29:1|0'],
  ['insert 65,search 46,delete 68,delete 18,search 5,search 99,insert 26,delete 82,delete 13,insert 37,delete 31,search 19,delete 39,search 44,delete 66,search 32,insert 71,delete 43,insert 44,delete 62,insert 32,delete 45', '37:3 26:2 32:1 65:2 44:1 71:1|000000'],
  ['delete 2,delete 13,search 3,search 4,insert 2,search 10,insert 1,insert 4,delete 3,insert 10,insert 3,search 14,delete 15,delete 9,insert 13,delete 8,search 8,insert 15,insert 13,insert 4,insert 15', '4:3 2:2 1:1 3:1 13:2 10:1 15:1|00000'],
];

/** Checks the AVL rules on a finished picture: search order, heights shown correctly, balance factors within 1. */
function expectAvl(picture: TreePicture) {
  expectProperTree(picture);
  const values = inOrderValues(picture);
  for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1]);
  const h = heights(picture);
  const byId = nodeMap(picture);
  for (const node of picture.nodes) {
    const shown = readSub(node);
    const real = (h.get(byId.get(node.left!)?.id ?? -1) ?? 0) - (h.get(byId.get(node.right!)?.id ?? -1) ?? 0);
    expect(shown.height).toBe(h.get(node.id));
    expect(shown.balance).toBe(real);
    expect(Math.abs(real)).toBeLessThanOrEqual(1);
    expect(node.alert).toBe(false);
  }
}

describe('AVL tree', () => {
  it.each(AVL_CASES)('matches the code samples: %s', (text, expected) => {
    const list = ops(text);
    const steps = runAvl(list);
    const last = steps.at(-1)!.state;
    const digits = results(steps)
      .filter((result) => result.startsWith('search'))
      .map((result) => (result.endsWith(': found') ? '1' : '0'))
      .join('');
    expect(`${preorder(last)}|${digits}`).toBe(expected);
    expectAvl(last);
  });

  it('names the four rotation cases', () => {
    const notes = (text: string) => runAvl(ops(text)).map((step) => step.note).join(' ');
    expect(notes('insert 30,insert 20,insert 10')).toContain('left-left case');
    expect(notes('insert 10,insert 20,insert 30')).toContain('right-right case');
    expect(notes('insert 30,insert 10,insert 20')).toContain('left-right case');
    expect(notes('insert 10,insert 30,insert 20')).toContain('right-left case');
  });

  it('shows a rotation as its own steps, with z out of balance first', () => {
    const steps = runAvl(ops('insert 30,insert 20,insert 10'));
    const alert = steps.findIndex((step) => step.state.nodes.some((node) => node.alert));
    expect(alert).toBeGreaterThan(0);
    const z = steps[alert].state.nodes.find((node) => node.alert)!;
    expect(z.value).toBe(30);
    expect(readSub(z)).toEqual({ height: 3, balance: 2 });
    // The rotation itself is a later step of its own, on the rotateRight line.
    const rotation = steps.findIndex((step) => step.line === 21);
    expect(rotation).toBeGreaterThan(alert);
    expect(preorder(steps[rotation].state)).toBe('20:2 10:1 30:1');
  });

  it('copies in the successor when the deleted node has two children', () => {
    const steps = runAvl(ops('insert 50,insert 30,insert 70,insert 60,insert 80,delete 50'));
    const notes = steps.map((step) => step.note).join(' ');
    expect(notes).toContain('in-order successor');
    expect(inOrderValues(steps.at(-1)!.state)).toEqual([30, 60, 70, 80]);
  });

  it('reports a missing value and an empty tree without changing anything', () => {
    const steps = runAvl(ops('delete 5,search 5,insert 5,delete 7,search 5'));
    expect(results(steps)).toEqual(['delete 5: not in the tree', 'search 5: not found', 'delete 7: not in the tree', 'search 5: found']);
  });

  it('keeps every AVL rule after every operation of long random runs', { timeout: 60_000 }, () => {
    for (let seed = 1; seed <= 60; seed++) {
      const list = randomOps(seed, 150, ['insert', 'delete', 'search'], seed % 3 === 0 ? 99 : 30);
      const steps = runAvl(list);
      const { states, found } = model(list);
      const finished = afterEachOp(steps);
      expect(finished).toHaveLength(list.length);
      finished.forEach((step, i) => {
        expect(inOrderValues(step.state)).toEqual(states[i]);
        expectAvl(step.state);
      });
      expect(results(steps).filter((result) => result.startsWith('search'))).toEqual(found);
    }
  });

  it('keeps the height within 1.44 log2(n + 2)', { timeout: 60_000 }, () => {
    for (let seed = 100; seed < 110; seed++) {
      const steps = runAvl(randomOps(seed, 300, ['insert', 'delete'], 99));
      for (const step of afterEachOp(steps)) {
        const n = step.state.nodes.length;
        const h = n === 0 ? 0 : Math.max(...heights(step.state).values());
        expect(h).toBeLessThanOrEqual(1.4405 * Math.log2(n + 2) - 0.3277 + 1e-9);
      }
    }
  });
});

/* ---------- Red-black tree ---------- */

/** The tree in pre-order as key and colour, the way the code samples print it: "20B 10R 5B". */
function preorderColours(picture: TreePicture): string {
  const byId = nodeMap(picture);
  const out: string[] = [];
  const walk = (id: number | undefined) => {
    if (id === undefined) return;
    const node = byId.get(id)!;
    out.push(`${node.value}${node.colour === 'red' ? 'R' : 'B'}`);
    walk(node.left);
    walk(node.right);
  };
  walk(picture.root);
  return out.join(' ');
}

// [operations, what the code samples print]. The second is exercise 13.3-2 of
// Cormen et al. (insert 41, 38, 31, 12, 19, 8), the third ends in the tree of
// their figure 13.4, the rest are random lists run through all four samples.
const RB_CASES: [string, string][] = [
  ['insert 10,insert 20,insert 30,insert 15,insert 25,insert 5,insert 1,search 25,search 26', '20B 10R 5B 1R 15B 30B 25R|10'],
  ['insert 41,insert 38,insert 31,insert 12,insert 19,insert 8', '38B 19R 12B 8R 31B 41B|'],
  ['insert 11,insert 2,insert 14,insert 1,insert 7,insert 15,insert 5,insert 8,insert 4', '7B 2R 1B 5B 4R 11R 8B 14B 15R|'],
  ['insert 1,insert 2,insert 3,insert 4,insert 5,insert 6,insert 7,insert 8,insert 9,insert 10', '4B 2B 1B 3B 6B 5B 8R 7B 9B 10R|'],
  ['search 28,search 27,search 13,insert 30,insert 16,insert 3,insert 26,insert 14,search 9,search 21,insert 9,insert 28,insert 9,search 15,insert 18,insert 30,insert 5,insert 23,insert 4,search 9,insert 7,search 21', '16B 9B 4R 3B 5B 7R 14B 28B 23B 18R 26R 30B|00000010'],
  ['insert 17,insert 9,insert 1,search 2,insert 24,insert 7,insert 8,search 4,insert 21,insert 16,insert 29,insert 17,insert 7,search 11,insert 29,insert 21,insert 12,search 27,insert 3,insert 29,insert 6,insert 22,search 28,insert 10', '9B 7B 3B 1R 6R 8B 21B 16R 12B 10R 17B 24B 22R 29R|00000'],
  ['insert 11,insert 15,insert 5,insert 6,insert 6,search 7,search 13,search 7,search 9,insert 12,insert 15,insert 8,insert 3,insert 5,insert 15,search 3,insert 7,insert 5,insert 12,search 5,insert 4,insert 9', '11B 6R 4B 3R 5R 8B 7R 9R 15B 12R|000011'],
  ['insert 24,insert 17,insert 16,insert 16,insert 57,search 13,insert 26,insert 16,insert 15,insert 7,insert 3,insert 31,search 15,search 59,insert 57,insert 8,insert 39,search 38,insert 5,insert 56,insert 39,insert 50,insert 1', '17B 15B 7R 3B 1R 5R 8B 16B 26B 24B 39R 31B 56B 50R 57R|0100'],
  ['insert 2,insert 28,search 25,insert 27,search 21,insert 4,insert 26,search 7,insert 11,insert 1,insert 30,insert 23,search 30,insert 20,insert 28,insert 24,insert 14,insert 17,search 12,insert 2', '23B 4B 2B 1R 14R 11B 20B 17R 27B 26B 24R 28B 30R|00010'],
  ['insert 4,insert 25,insert 4,insert 19,insert 28,search 28,insert 4,insert 15,insert 10,insert 10,insert 17,insert 13,insert 1,search 28,search 13,insert 6,insert 26,insert 19,insert 8,insert 30,insert 27,insert 8', '10B 4B 1B 6B 8R 19B 15B 13R 17R 26R 25B 28B 27R 30R|111'],
  ['insert 29,insert 11,search 17,search 14,insert 17,insert 17,insert 29,insert 6,insert 19,insert 12,insert 21,insert 2,insert 1,search 10,insert 18,insert 10,insert 4,insert 22,insert 6,insert 18,insert 28,insert 18,insert 5,insert 14', '17B 6B 2R 1B 4B 5R 11R 10B 12B 14R 21B 19B 18R 28B 22R 29R|000'],
  ['insert 65,search 46,insert 68,insert 18,search 5,search 99,insert 26,search 82,insert 13,insert 37,search 31,search 19,insert 39,search 44,insert 66,search 32,insert 71,insert 43,insert 44,insert 62,insert 32,search 45', '37B 18B 13B 26B 32R 65B 43R 39B 44B 62R 68B 66R 71R|000000000'],
];

/** Checks every red-black rule on a finished picture, with the search order and a proper tree shape. */
function expectRedBlack(picture: TreePicture) {
  expectProperTree(picture);
  const values = inOrderValues(picture);
  for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThan(values[i - 1]);
  const rules = checkRules(picture);
  expect(rules.rootBlack).toBe(true);
  expect(rules.noRedRed).toBe(true);
  expect(rules.blackHeight).toBeDefined();
  for (const node of picture.nodes) expect(node.sub).toBe(node.colour === 'red' ? 'R' : 'B');
  // The rules keep the height within 2 log2(n + 1).
  const n = picture.nodes.length;
  const h = n === 0 ? 0 : Math.max(...heights(picture).values());
  expect(h).toBeLessThanOrEqual(2 * Math.log2(n + 1) + 1e-9);
}

describe('Red-black tree', () => {
  it.each(RB_CASES)('matches the code samples: %s', (text, expected) => {
    const steps = runRedBlack(ops(text));
    const last = steps.at(-1)!.state;
    const digits = results(steps)
      .filter((result) => result.startsWith('search'))
      .map((result) => (result.endsWith(': found') ? '1' : '0'))
      .join('');
    expect(`${preorderColours(last)}|${digits}`).toBe(expected);
    expectRedBlack(last);
  });

  it('checkRules spots each broken rule', () => {
    const pic = (nodes: TreePicture['nodes']): TreePicture => ({ nodes, root: 0, columns: 7, levels: 2 });
    expect(checkRules(pic([{ id: 0, value: 5, colour: 'red' }])).rootBlack).toBe(false);
    expect(checkRules(pic([{ id: 0, value: 5, colour: 'black', left: 1 }, { id: 1, value: 3, colour: 'red', left: 2 }, { id: 2, value: 1, colour: 'red' }])).noRedRed).toBe(false);
    expect(checkRules(pic([{ id: 0, value: 5, colour: 'black', left: 1 }, { id: 1, value: 3, colour: 'black' }])).blackHeight).toBeUndefined();
    expect(checkRules(pic([{ id: 0, value: 5, colour: 'black', left: 1, right: 2 }, { id: 1, value: 3, colour: 'red' }, { id: 2, value: 8, colour: 'red' }])).blackHeight).toBe(1);
  });

  it('shows the recolour case and both rotation cases one at a time', () => {
    const steps = runRedBlack(ops('insert 10,insert 20,insert 30,insert 15'));
    const lines = steps.map((step) => step.line);
    // insert 30 under 20 under 10: uncle empty, so a straight-line rotation (line 15).
    expect(lines).toContain(15);
    // insert 15: uncle 30 is red, so a recolour (line 11).
    expect(lines).toContain(11);
    const bend = runRedBlack(ops('insert 30,insert 10,insert 20'));
    expect(bend.some((step) => step.line === 14)).toBe(true);
    expect(preorderColours(bend.at(-1)!.state)).toBe('20B 10R 30R');
    // Right after the red leaf goes in under a red parent, the red-child rule is broken in the picture.
    const added = bend.filter((step) => step.line === 5).at(-1)!;
    expect(checkRules(added.state).noRedRed).toBe(false);
  });

  it('keeps every red-black rule after every operation of long random runs', { timeout: 60_000 }, () => {
    for (let seed = 1; seed <= 60; seed++) {
      const list = randomOps(seed, 150, ['insert', 'search'], seed % 3 === 0 ? 99 : 40);
      const steps = runRedBlack(list);
      const { states, found } = model(list);
      const finished = afterEachOp(steps);
      expect(finished).toHaveLength(list.length);
      finished.forEach((step, i) => {
        expect(inOrderValues(step.state)).toEqual(states[i]);
        expectRedBlack(step.state);
      });
      expect(results(steps).filter((result) => result.startsWith('search'))).toEqual(found);
    }
  });

  it('keeps every node it has seen: no node is lost or duplicated on any step', { timeout: 60_000 }, () => {
    const steps = runRedBlack(randomOps(7, 200, ['insert', 'search'], 99));
    for (const step of steps) expectProperTree(step.state);
  });
});

/* ---------- B-tree ---------- */

// [operations, what the code samples print]: the tree as "keys(child)(child)", then one digit per search.
// Sorted 1 to 10 gives the tree worked out by hand with the top-down insert of Cormen et al. (t = 2).
const BT_CASES: [string, string][] = [
  ['insert 10,insert 20,insert 30,insert 40,insert 50,insert 60,insert 70,insert 25,insert 35,insert 80,search 35,search 45', '20,40,60(10)(25,30,35)(50)(70,80)|10'],
  ['insert 1,insert 2,insert 3,insert 4,insert 5,insert 6,insert 7,insert 8,insert 9,insert 10', '4(2(1)(3))(6,8(5)(7)(9,10))|'],
  ['insert 5,search 5,search 7', '5|10'],
  ['search 3', '|0'],
  ['insert 2,insert 2,insert 1,insert 3,insert 2,insert 4,insert 2', '2(1)(3,4)|'],
  ['insert 97,search 81,insert 71,insert 34,insert 52,search 44,insert 99,search 62,search 52,insert 18,search 50,search 67,search 8,insert 31,search 61,search 58,search 92,insert 21,insert 99,insert 34,search 67,insert 95', '34,71(18,21,31)(52)(95,97,99)|00010000000'],
  ['insert 21,insert 55,search 54,insert 9,insert 27,insert 9,insert 54,insert 11,insert 25,insert 19,insert 12,search 31,insert 51,search 9,insert 18,insert 41,insert 25,search 9,insert 46,search 56,insert 19', '21(11,18(9)(12)(19))(27,54(25)(41,46,51)(55))|00110'],
  ['insert 4,insert 2,insert 5,insert 13,insert 10,insert 1,search 10,insert 9,insert 3,search 2,search 9,insert 10,insert 7,insert 14,insert 2,insert 1,insert 13,search 12,insert 7,insert 9,insert 7,insert 5,search 9,insert 14', '4(2(1)(3))(7,10(5)(9)(13,14))|11101'],
  ['search 82,insert 28,insert 61,search 62,insert 66,insert 35,insert 17,insert 47,insert 94,insert 59,insert 54,search 51,search 88,insert 51,insert 46,insert 16,insert 52,insert 87,search 57,insert 55,insert 30,search 57,insert 40', '47(28,35(16,17)(30)(40,46))(54,61(51,52)(55,59)(66,87,94))|000000'],
  ['insert 12,search 20,search 14,insert 21,insert 10,insert 20,insert 29,search 27,insert 19,insert 5,insert 17,insert 28,insert 29,search 16,search 6,search 27,insert 27,insert 12,insert 15,search 16', '12,19,21(5,10)(15,17)(20)(27,28,29)|0000000'],
  ['insert 7,insert 7,insert 15,insert 7,insert 9,search 14,insert 13,insert 13,insert 9,search 8,insert 5,search 1,insert 10,insert 12,insert 7,insert 6,insert 2,insert 10,insert 5,insert 10,insert 12', '9(6(2,5)(7))(13(10,12)(15))|000'],
  ['insert 8,insert 20,search 17,insert 14,insert 18,search 16,search 21,insert 9,search 14,insert 18,search 3,insert 19,insert 22,insert 30,insert 11,insert 9,insert 7,search 19,insert 4,insert 26', '14(9(4,7,8)(11))(19,22(18)(20)(26,30))|000101'],
  ['insert 10,insert 14,search 13,insert 9,search 3,search 14,insert 10,search 3,insert 5,insert 4,insert 13,insert 2,insert 11,search 8,insert 7,insert 10,insert 8,insert 5,search 6,insert 13,insert 9,insert 12,search 14,search 5', '10(5,8(2,4)(7)(9))(13(11,12)(14))|00100011'],
];

/**
 * Checks the B-tree rules on a picture: every node is reached once, holds 1 to 3
 * keys in order (only an empty tree has an empty root), has keys + 1 children
 * or none, every key lies between the two keys of its parent around it, and
 * all leaves are at the same depth.
 */
function bTreeProblem(state: BState): string | undefined {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const seen = new Set<number>();
  const leafDepths = new Set<number>();
  const walk = (id: number, depth: number, low: number, high: number): string | undefined => {
    if (seen.has(id)) return `node ${id} is reached twice`;
    seen.add(id);
    const node = byId.get(id);
    if (!node) return `node ${id} is missing`;
    if (id !== state.root && node.keys.length === 0) return `node ${id} is empty`;
    if (node.keys.length > MAX_KEYS) return `node ${id} holds ${node.keys.length} keys`;
    for (let i = 0; i < node.keys.length; i++) {
      if (node.keys[i] <= (i === 0 ? low : node.keys[i - 1]) || node.keys[i] >= high) return `key ${node.keys[i]} is out of order`;
    }
    if (node.children.length === 0) {
      leafDepths.add(depth);
      return undefined;
    }
    if (node.children.length !== node.keys.length + 1) return `node ${id} has ${node.children.length} children for ${node.keys.length} keys`;
    for (let i = 0; i < node.children.length; i++) {
      const problem = walk(node.children[i], depth + 1, i === 0 ? low : node.keys[i - 1], i === node.keys.length ? high : node.keys[i]);
      if (problem) return problem;
    }
    return undefined;
  };
  const problem = walk(state.root, 0, -Infinity, Infinity);
  if (problem) return problem;
  if (seen.size !== state.nodes.length) return 'a node is not reachable from the root';
  if (leafDepths.size !== 1) return `leaves at depths ${[...leafDepths].join(', ')}`;
  return undefined;
}

function expectBTree(state: BState) {
  expect(bTreeProblem(state)).toBeUndefined();
}

describe('B-tree', () => {
  it.each(BT_CASES)('matches the code samples: %s', (text, expected) => {
    const steps = runBTree(ops(text));
    const last = steps.at(-1)!.state;
    const digits = results(steps)
      .filter((result) => result.startsWith('search'))
      .map((result) => (result.endsWith(': found') ? '1' : '0'))
      .join('');
    expect(`${bTreeText(last)}|${digits}`).toBe(expected);
    expectBTree(last);
  });

  it('splits a full root into a new root with two children', () => {
    const steps = runBTree(ops('insert 1,insert 2,insert 3,insert 4'));
    const split = steps.filter((step) => step.line === 1);
    expect(split).toHaveLength(2);
    expect(bTreeText(split[0].state)).toBe('1,2,3');
    expect(bTreeText(split[1].state)).toBe('2(1)(3)');
    expect(split[1].state.splits).toBe(1);
  });

  it('splits a full child on the way down, then looks at the parent again', () => {
    const steps = runBTree(ops('insert 10,insert 20,insert 30,insert 40,insert 50,insert 60'));
    const at = steps.findIndex((step) => step.line === 8);
    expect(steps[at - 1].line).toBe(7);
    expect(bTreeText(steps[at].state)).toBe('20,40(10)(30)(50)');
    // The key that moved up is picked out.
    const parent = steps[at].state.nodes.find((node) => node.id === steps[at].state.root)!;
    expect(parent.keyMarks?.[40]).toBe('new');
    expect(steps[at + 1].line).toBe(9);
  });

  it('keeps every B-tree rule after every step of long random runs', { timeout: 60_000 }, () => {
    for (let seed = 1; seed <= 60; seed++) {
      const list = randomOps(seed, 150, ['insert', 'search'], seed % 3 === 0 ? 99 : 40);
      const steps = runBTree(list);
      const { states, found } = model(list);
      for (const step of steps) {
        const problem = bTreeProblem(step.state);
        if (problem) expect.fail(`seed ${seed}: ${problem}`);
      }
      const finished = afterEachOp(steps);
      expect(finished).toHaveLength(list.length);
      finished.forEach((step, i) => expect(bTreeKeys(step.state)).toEqual(states[i]));
      expect(results(steps).filter((result) => result.startsWith('search'))).toEqual(found);
    }
  });

  it('keeps the tree shallow: never more levels than log2(n + 1)', () => {
    const steps = runBTree(randomOps(5, 400, ['insert'], 99));
    for (const step of afterEachOp(steps)) {
      const n = bTreeKeys(step.state).length;
      let levels = 1;
      let id = step.state.root;
      for (;;) {
        const node = step.state.nodes.find((candidate) => candidate.id === id)!;
        if (node.children.length === 0) break;
        id = node.children[0];
        levels++;
      }
      if (n > 0) expect(levels).toBeLessThanOrEqual(Math.log2(n + 1) + 1e-9);
    }
  });
});

/* ---------- Every page and every code sample ---------- */

/** Carries out the operations as the page would: through the same parser, with its limits. */
function play(structure: Structure, text: string) {
  const { ops: list, error } = parseOps(text, structure.operations);
  if (!list) throw new Error(error);
  return structure.run(list);
}

describe.each(structures.map((structure) => [structure.id, structure] as const))('structure %s', (_id, structure) => {
  it('opens on a run of a sensible length, and every preset works', () => {
    const steps = play(structure, structure.defaultOps);
    expect(steps.length).toBeGreaterThanOrEqual(10);
    expect(steps.length).toBeLessThanOrEqual(120);
    expect(structure.presets.some((preset) => preset.ops === structure.defaultOps)).toBe(true);
    for (const preset of structure.presets) {
      const run = play(structure, preset.ops);
      expect(run.length).toBeGreaterThan(0);
      for (const step of run) {
        expect(step.note.length).toBeGreaterThan(10);
        expect(step.line).toBeGreaterThanOrEqual(0);
        expect(step.line).toBeLessThan(structure.pseudocode.length);
      }
    }
  });

  it('handles the largest input the page allows', () => {
    const list = Array.from({ length: 24 }, (_, i) => `insert ${99 - i * 4}`).join(', ');
    const steps = play(structure, list);
    expect(steps.length).toBeLessThan(1000);
    expect(renderToString(structure.render(steps.at(-1)!.state)).length).toBeGreaterThan(200);
  });

  it('has code in four languages whose markers match the pseudocode', () => {
    const used = new Set<number>();
    for (const preset of structure.presets) for (const step of play(structure, preset.ops)) used.add(step.line);
    for (const language of LANGUAGES) {
      if (language.id === 'pseudocode') continue;
      const lines = parseCode(structure.sources[language.id as Exclude<Language, 'pseudocode'>]);
      const marked = new Set(lines.flatMap((line) => (line.step === undefined ? [] : [line.step])));
      for (const line of marked) expect(line).toBeLessThan(structure.pseudocode.length);
      for (const line of used) expect(marked, `${language.id}: pseudocode line ${line}`).toContain(line);
      expect(lines.some((line) => line.text.includes('@@'))).toBe(false);
      expect(lines.length).toBeLessThanOrEqual(90);
    }
  });

  it('draws every step of every preset, and the empty structure', { timeout: 60_000 }, () => {
    for (const preset of structure.presets) {
      for (const step of play(structure, preset.ops)) expect(renderToString(structure.render(step.state)).length).toBeGreaterThan(200);
    }
    expect(renderToString(structure.render(undefined)).length).toBeGreaterThan(200);
  });
});

describe.each(topics.map((topic) => [topic.id, topic] as const))('page %s', (_id, topic) => {
  it('draws', () => {
    expect(renderToString(topic.render()).length).toBeGreaterThan(200);
  });

  it('has a short summary and sits under Balanced trees', () => {
    expect(topic.group).toBe('Balanced trees');
    expect(topic.summary.length).toBeLessThanOrEqual(180);
  });
});

/* ---------- A second, independent check ---------- */

// Answers from a separate Python version written by a reviewer straight from
// the textbooks (recursive AVL with successor delete, CLRS 13.3 red-black
// insert, CLRS 18.2 B-tree insert with t = 2). It agreed with the pages on
// 2100 random lists; a few are kept here. AVL lists the keys in pre-order.
describe('agrees with an independent implementation', () => {
  const avlPre = (picture: TreePicture) => preorder(picture).replace(/:\d+/g, '');
  const digits = <S,>(steps: Step<S>[]) =>
    results(steps)
      .filter((result) => result.startsWith('search'))
      .map((result) => (result.endsWith(': found') ? '1' : '0'))
      .join('');

  it.each([
    ['insert 9,insert 29,insert 11,delete 20,insert 26,search 7,insert 5,delete 11,insert 1,insert 17,insert 11,insert 28,insert 4,insert 19,insert 19,insert 6,search 2,delete 4,insert 18,insert 14,delete 25,insert 19,insert 19,delete 15,insert 1', '17 9 5 1 6 11 14 26 19 18 29 28|00'],
    ['search 3,insert 10,delete 15,delete 3,delete 8,search 14,delete 22,insert 25,delete 6,insert 21,insert 20,delete 29,insert 29,insert 8,insert 14,insert 23,insert 13,insert 20,search 10,insert 17,delete 10,insert 5,search 4,insert 22,insert 30,delete 9,search 28,insert 18,insert 19,delete 16,insert 29,delete 11,insert 7,insert 17,insert 24,search 28,search 19,search 20,insert 2', '21 14 8 5 2 7 13 18 17 20 19 25 23 22 24 29 30|00100011'],
  ])('AVL: %s', (text, expected) => {
    const steps = runAvl(ops(text));
    expect(`${avlPre(steps.at(-1)!.state)}|${digits(steps)}`).toBe(expected);
  });

  it.each([
    ['search 65,insert 82,insert 85,insert 32,insert 11,search 34,search 66,search 44,insert 81,search 37,search 47,search 51,search 2,search 58,search 18,insert 97,search 71,search 33,search 27,insert 87,search 82,insert 77,insert 89,insert 21,insert 29', '82B 32R 21B 11R 29R 81B 77R 87R 85B 97B 89R|00000000000001'],
    ['insert 2,search 3,search 10,insert 8,insert 8,insert 8,insert 2,insert 5,search 8,search 3,insert 10,insert 4,insert 3,insert 4,search 3,insert 2,insert 3,search 9,insert 5,insert 6,search 9,insert 8,insert 4,search 9,insert 10', '5B 3B 2R 4R 8B 6R 10R|00101000'],
  ])('red-black: %s', (text, expected) => {
    const steps = runRedBlack(ops(text));
    expect(`${preorderColours(steps.at(-1)!.state)}|${digits(steps)}`).toBe(expected);
  });

  it.each([
    ['insert 9,search 3,insert 1,insert 4,insert 22,insert 13,search 19,search 10,insert 11,insert 8,search 24,insert 17,search 11,insert 16,insert 19,search 17,insert 4,insert 2,insert 16,search 24,search 28,insert 3,insert 17,insert 23,search 20,insert 17,search 9,insert 16,insert 13,insert 12,insert 13,insert 2,insert 4,search 18,search 13,search 26', '4,13(2(1)(3))(9(8)(11,12))(17(16)(19,22,23))|0000110001010'],
    ['insert 10,search 84,search 52,insert 57,insert 53,insert 92,search 75,insert 45,insert 56,search 14,search 90,insert 6,insert 7,search 53,search 96,search 90,insert 82,insert 43,insert 46,search 83,insert 80,insert 12,search 28,search 20,search 21,insert 4,insert 17,insert 78,search 16', '53(10,45(4,6,7)(12,17,43)(46))(57,82(56)(78,80)(92))|0000010000000'],
  ])('B-tree: %s', (text, expected) => {
    const steps = runBTree(ops(text));
    expect(`${bTreeText(steps.at(-1)!.state)}|${digits(steps)}`).toBe(expected);
  });
});

/* ---------- What the visitor sees ---------- */

describe('pictures and notes', () => {
  const viewBox = (html: string) => html.match(/viewBox="([^"]+)"/)?.[1];

  it('keeps the AVL picture the same size when the tree becomes empty', () => {
    const steps = runAvl(ops('insert 5,insert 3,delete 3,delete 5'));
    const avl = structures.find((structure) => structure.id === 'avl-tree')!;
    const full = renderToString(avl.render(steps[0].state));
    const empty = renderToString(avl.render(steps.at(-1)!.state));
    expect(steps.at(-1)!.state.nodes).toHaveLength(0);
    expect(empty).toContain('The tree is empty');
    expect(viewBox(empty)).toBe(viewBox(full));
  });

  it('says why a repeated B-tree key still leaves a split behind', () => {
    const steps = runBTree(ops('insert 1,insert 2,insert 3,insert 2'));
    const note = steps.at(-1)!.note;
    expect(note).toContain('not added again');
    expect(note).toContain('split made on the way down stays');
    expect(bTreeText(steps.at(-1)!.state)).toBe('2(1)(3)');
    expect(runBTree(ops('insert 1,insert 1')).at(-1)!.note).toContain('Nothing changes');
  });

  it('does not talk about levels for an empty B-tree', () => {
    const bTree = structures.find((structure) => structure.id === 'b-tree')!;
    const html = renderToString(bTree.render(undefined));
    expect(html).toContain('The tree is empty, so there is nothing to compare yet.');
    expect(html).not.toContain('for these');
  });
});

describe('the pack', () => {
  it('lists every topic of the assignment, with the ids other pages link to', () => {
    expect(topics.map((topic) => topic.id)).toEqual(EXPECTED_IDS);
  });
});
