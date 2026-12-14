// The three pilot simulations: bubble sort, the additive (Caesar) cipher and the binary search tree.
//
// Three kinds of test:
//   - characterization: for fixed inputs, the steps each simulation makes today, kept as golden values, so a
//     later change to the player or the adapters cannot alter them unnoticed;
//   - oracles (docs/spec/R8-oracles.md): the answers are right, checked against an independent calculation;
//   - the trace contract: the shared trace shape says the same as the simulation's own steps.

import { describe, expect, it } from 'vitest';
import { findCipher } from '../ciphers';
import { letterTrace } from '../ciphers/trace';
import type { StripTrace } from '../ciphers/types';
import { bubbleSort } from '../dsa/sorting';
import { arrayTrace } from '../dsa/trace';
import { structures } from '../structures';
import { structureTrace } from '../structures/trace';
import { parseOps } from '../structures/types';
import { createPlayer } from './player';
import { PILOTS, stateAt, type Trace } from './trace';

/** A short fingerprint of any value: it changes if anything inside the value changes. */
function fingerprint(value: unknown) {
  let hash = 0x811c9dc5;
  for (const ch of JSON.stringify(value)) hash = Math.imul(hash ^ ch.charCodeAt(0), 0x01000193) >>> 0;
  return hash.toString(16).padStart(8, '0');
}

const additive = findCipher('additive')!;
const bst = structures.find((structure) => structure.id === 'binary-search-tree')!;
const strip = (text: string, k: number, mode: 'encrypt' | 'decrypt') => additive.run(text, { k: String(k) }, mode) as StripTrace;
const bstSteps = (text: string) => {
  const ops = parseOps(text, bst.operations).ops!;
  return { ops, steps: bst.run(ops) };
};

interface BstPicture {
  nodes: { id: number; value: number; left?: number; right?: number; state: string }[];
  root?: number;
}

/** The values of a tree read left to right, and whether every node sits on the correct side of its ancestors. */
function readTree(picture: BstPicture) {
  const byId = new Map(picture.nodes.map((node) => [node.id, node]));
  const inOrder: number[] = [];
  let ordered = true;
  const walk = (id: number | undefined, low: number, high: number) => {
    if (id === undefined) return;
    const node = byId.get(id)!;
    if (node.value <= low || node.value >= high) ordered = false;
    walk(node.left, low, node.value);
    inOrder.push(node.value);
    walk(node.right, node.value, high);
  };
  walk(picture.root, -Infinity, Infinity);
  return { inOrder, ordered, reachable: inOrder.length === picture.nodes.length };
}

const SORT_INPUTS: number[][] = [
  [5, 3, 8, 1, 9, 2, 7],
  [1, 2, 3, 4, 5, 6],
  [9, 7, 5, 3, 1],
  [4, 2, 4, 1, 2, 4, 1],
  [2, 1],
  [7],
  [34, 12, 78, 5, 56, 91, 23, 67, 45, 8],
  [12, 45, 7, 23, 56, 89, 34, 1, 67, 90, 21, 43, 65, 8, 99, 3],
];

describe('characterization: the steps made today', () => {
  it('bubble sort on the page\'s own example', () => {
    const steps = bubbleSort.run([34, 12, 78, 5, 56, 91, 23, 67, 45, 8]);
    const last = steps[steps.length - 1];
    expect({
      steps: steps.length,
      first: { compare: steps[0].compare, note: steps[0].note, line: steps[0].line },
      second: { moved: steps[1].moved, array: steps[1].array },
      final: { array: last.array, comparisons: last.comparisons, moves: last.moves, note: last.note },
      all: fingerprint(steps),
    }).toMatchInlineSnapshot(`
      {
        "all": "13eb6ada",
        "final": {
          "array": [
            5,
            8,
            12,
            23,
            34,
            45,
            56,
            67,
            78,
            91,
          ],
          "comparisons": 45,
          "moves": 23,
          "note": "That pass made no swaps, so everything is already in order.",
        },
        "first": {
          "compare": [
            0,
            1,
          ],
          "line": 2,
          "note": "34 is larger than 12, so they are out of order.",
        },
        "second": {
          "array": [
            12,
            34,
            78,
            5,
            56,
            91,
            23,
            67,
            45,
            8,
          ],
          "moved": [
            0,
            1,
          ],
        },
        "steps": 78,
      }
    `);
  });

  it('bubble sort on sorted, reversed and repeated values', () => {
    expect(
      [[1, 2, 3, 4, 5, 6], [9, 7, 5, 3, 1], [4, 2, 4, 1, 2, 4, 1]].map((values) => {
        const steps = bubbleSort.run(values);
        const last = steps[steps.length - 1];
        return `${steps.length} steps, ${last.comparisons} comparisons, ${last.moves} moves, ids ${last.ids.join('')}, ${fingerprint(steps)}`;
      }),
    ).toMatchInlineSnapshot(`
      [
        "7 steps, 5 comparisons, 0 moves, ids 012345, 7784dde4",
        "25 steps, 10 comparisons, 10 moves, ids 43210, 285d5caa",
        "39 steps, 21 comparisons, 11 moves, ids 3614025, d374c232",
      ]
    `);
  });

  it('the additive cipher on the book examples', () => {
    const encrypt = strip('hello', 15, 'encrypt');
    const decrypt = strip('WTAAD', 15, 'decrypt');
    expect({
      output: [encrypt.output, decrypt.output, strip('attack at dawn', 3, 'encrypt').output],
      first: encrypt.steps[0],
      shape: { view: encrypt.view, showNumbers: encrypt.showNumbers, keyStream: encrypt.keyStream },
      all: [fingerprint(encrypt), fingerprint(decrypt)],
    }).toMatchInlineSnapshot(`
      {
        "all": [
          "1ccbb90a",
          "b2ff38cf",
        ],
        "first": {
          "calc": "(07 + 15) mod 26 = 22",
          "inChar": "h",
          "inNum": 7,
          "keyNum": 15,
          "mapping": "PQRSTUVWXYZABCDEFGHIJKLMNO",
          "out": "W",
          "outChar": "W",
          "outNum": 22,
          "plainIndex": 7,
        },
        "output": [
          "WTAAD",
          "hello",
          "DWWDFNDWGDZQ",
        ],
        "shape": {
          "keyStream": "none",
          "showNumbers": true,
          "view": "strip",
        },
      }
    `);
  });

  it('the binary search tree on the page\'s own example', () => {
    const { steps } = bstSteps(bst.defaultOps);
    const last = steps[steps.length - 1];
    const afterInserts = [...steps].reverse().find((step) => step.op === 6)!;
    expect({
      steps: steps.length,
      first: { note: steps[0].note, line: steps[0].line },
      tree: readTree(afterInserts.state as BstPicture).inOrder,
      results: steps.filter((step) => step.result).map((step) => step.result).filter((result, i, all) => all.indexOf(result) === i).slice(-3),
      final: { op: last.op, line: last.line, note: last.note },
      all: fingerprint(steps),
    }).toMatchInlineSnapshot(`
      {
        "all": "5713adcc",
        "final": {
          "line": 16,
          "note": "Everything to the left of 80 has been visited, so visit 80. Then walk its right subtree.",
          "op": 9,
        },
        "first": {
          "line": 1,
          "note": "The tree is empty, so 50 becomes the root.",
        },
        "results": [
          "inorder: 20 30 40 50 60",
          "inorder: 20 30 40 50 60 70",
          "inorder: 20 30 40 50 60 70 80",
        ],
        "steps": 25,
        "tree": [
          20,
          30,
          40,
          50,
          60,
          70,
          80,
        ],
      }
    `);
  });

  it('the binary search tree on a chain and on a repeated value', () => {
    expect(
      ['insert 10, insert 20, insert 30, insert 40, insert 50, insert 60, search 60', 'insert 8, insert 3, insert 10, insert 3'].map((text) => {
        const { steps } = bstSteps(text);
        return `${steps.length} steps, ${fingerprint(steps)}`;
      }),
    ).toMatchInlineSnapshot(`
      [
        "22 steps, 25ce2716",
        "5 steps, 25e4ba42",
      ]
    `);
  });
});

describe('oracle: bubble sort', () => {
  it.each(SORT_INPUTS)('sorts %j the way the platform sort does', (...values) => {
    const steps = bubbleSort.run(values);
    const last = steps[steps.length - 1];
    expect(last.array).toEqual([...values].sort((x, y) => x - y));
    for (const step of steps) expect([...step.array].sort((x, y) => x - y)).toEqual([...values].sort((x, y) => x - y));
  });

  it('is stable: equal values keep the order they came in', () => {
    for (const values of SORT_INPUTS) {
      const last = bubbleSort.run(values).at(-1)!;
      // ids are the original positions. Among equal values they must still be rising.
      last.array.forEach((value, i) => {
        if (i > 0 && last.array[i - 1] === value) expect(last.ids[i - 1]).toBeLessThan(last.ids[i]);
      });
    }
  });

  it('counts exactly the comparisons and swaps it shows', () => {
    for (const values of SORT_INPUTS) {
      const steps = bubbleSort.run(values);
      const trace = arrayTrace(bubbleSort, values, steps);
      const count = (type: string) => trace.steps.filter((step) => step.event.type === type).length;
      expect(count('compare')).toBe(trace.result.stats.comparisons);
      expect(count('move')).toBe(trace.result.stats.moves);
      // Counted again from scratch: one swap for every pair that is out of order.
      let inversions = 0;
      values.forEach((value, i) => values.slice(i + 1).forEach((later) => (inversions += value > later ? 1 : 0)));
      expect(trace.result.stats.moves).toBe(inversions);
    }
  });
});

describe('oracle: the additive (Caesar) cipher', () => {
  const message = 'thequickbrownfoxjumpsoverthelazydog';
  // Worked out here without the cipher's own code.
  const shift = (text: string, k: number) => [...text].map((ch) => String.fromCharCode(((ch.charCodeAt(0) - 97 + k + 26) % 26) + 97)).join('');

  it('decrypting what was encrypted gives the message back, for every key from 0 to 25', () => {
    for (let k = 0; k < 26; k++) {
      const secret = strip(message, k, 'encrypt').output;
      expect(secret).toBe(shift(message, k).toUpperCase());
      expect(strip(secret, k, 'decrypt').output).toBe(message);
    }
  });

  it('a key of 13 undoes itself', () => {
    const once = strip(message, 13, 'encrypt').output;
    expect(strip(once, 13, 'encrypt').output.toLowerCase()).toBe(message);
  });

  it('works on letters only: spaces, digits and punctuation are left out of the steps', () => {
    // The brief (R8) expects non-letters to be kept. This site has always dropped them; recorded as an open
    // question for the owner in docs/DECISIONS.md, and kept as it is until they decide.
    const trace = strip('Attack at 9, now!', 3, 'encrypt');
    expect(trace.output).toBe('DWWDFNDWQRZ');
    expect(trace.steps).toHaveLength(11);
  });
});

describe('oracle: the binary search tree', () => {
  const programs = [bst.defaultOps, ...bst.presets.map((preset) => preset.ops), 'insert 5, insert 5, search 5, inorder', 'search 1, inorder'];

  it('keeps smaller values on the left and larger on the right after every step', () => {
    for (const text of programs) {
      for (const step of bstSteps(text).steps) {
        const tree = readTree(step.state as BstPicture);
        expect(tree.ordered).toBe(true);
        expect(tree.reachable).toBe(true);
        expect(tree.inOrder).toEqual([...tree.inOrder].sort((x, y) => x - y));
      }
    }
  });

  it('holds exactly the values inserted, each once', () => {
    for (const text of programs) {
      const { ops, steps } = bstSteps(text);
      const inserted = [...new Set(ops.filter((op) => op.name === 'insert').map((op) => op.value!))].sort((x, y) => x - y);
      expect(readTree(steps.at(-1)!.state as BstPicture).inOrder).toEqual(inserted);
    }
  });

  it('finds a value exactly when it was inserted before', () => {
    const { ops, steps } = bstSteps('insert 50, insert 30, insert 70, search 70, search 45, insert 45, search 45');
    const answers = ops.map((_, i) => [...steps].reverse().find((step) => step.op === i && step.result)?.result);
    expect(answers.filter(Boolean)).toEqual(['search 70: found', 'search 45: not found', 'search 45: found']);
  });
});

describe('the trace contract', () => {
  const sortValues = [34, 12, 78, 5, 56, 91, 23, 67, 45, 8];
  const sortSteps = bubbleSort.run(sortValues);
  const cipher = strip('hello world', 15, 'encrypt');
  const tree = bstSteps(bst.defaultOps);
  // Taken before the adapters see the steps, to show afterwards that the adapters changed nothing.
  const before = [fingerprint(sortSteps), fingerprint(cipher), fingerprint(tree.steps)];
  const traces: [string, Trace<unknown, unknown, unknown>, unknown[]][] = [
    ['bubble-sort', arrayTrace(bubbleSort, sortValues, sortSteps), sortSteps],
    ['additive', letterTrace('additive', cipher, 'encrypt'), cipher.steps.map((step) => ({ out: step.out }))],
    ['binary-search-tree', structureTrace(bst, tree.ops, tree.steps), tree.steps.map((step) => step.state)],
  ];

  it('covers exactly the pilots', () => {
    expect(traces.map(([id]) => id)).toEqual(PILOTS);
    for (const [id, trace] of traces) expect(trace.id).toBe(id);
  });

  it.each(traces)('%s: one trace step for each step of the simulation, unchanged and in order', (_id, trace, pictures) => {
    expect(trace.version).toBe(1);
    expect(trace.steps.map((step) => step.index)).toEqual(pictures.map((_, i) => i + 1));
    trace.steps.forEach((step, i) => expect(step.change).toEqual(pictures[i]));
  });

  it.each(traces)('%s: every step has a sentence to read out', (_id, trace) => {
    for (const step of trace.steps) {
      expect(step.a11y.trim().length).toBeGreaterThan(10);
      expect(step.a11y).toMatch(/[.!?]$/);
      expect(step.a11y).not.toMatch(/undefined|NaN|\[object/);
      expect(step.explain.what.length).toBeGreaterThan(0);
    }
    expect(trace.result.summary).not.toMatch(/undefined|NaN|\[object/);
  });

  it.each(traces)('%s: counters never go down, and the last ones are the result (contract 6)', (_id, trace) => {
    let before: Record<string, number> = {};
    for (const step of trace.steps) {
      for (const [name, value] of Object.entries(step.counters)) expect(value).toBeGreaterThanOrEqual(before[name] ?? 0);
      before = step.counters;
    }
    expect(trace.steps.at(-1)!.counters).toEqual(trace.result.stats);
  });

  it.each(traces)('%s: played on the player, reset, next/previous and seek all show the same pictures (contracts 1 to 3)', (_id, trace) => {
    const player = createPlayer();
    player.load(trace.steps.length);
    const picture = () => stateAt(trace, player.getState().step);
    expect(picture()).toBe(trace.initial);
    for (let n = 0; n <= trace.steps.length; n++) {
      player.goTo(n);
      const sought = picture();
      player.reset();
      expect(picture()).toBe(trace.initial);
      for (let i = 0; i < n; i++) player.next();
      expect(picture()).toBe(sought);
      for (let i = 0; i < n; i++) player.previous();
      expect(picture()).toBe(trace.initial);
    }
    player.dispose();
  });

  it('the adapters leave the simulation\'s own steps as they were', () => {
    expect([fingerprint(sortSteps), fingerprint(cipher), fingerprint(tree.steps)]).toEqual(before);
    expect(before[0]).toBe(fingerprint(bubbleSort.run(sortValues)));
    expect(before[2]).toBe(fingerprint(bst.run(tree.ops)));
  });

  it('says plaintext when decrypting and ciphertext when encrypting', () => {
    const back = letterTrace('additive', strip('WTAAD', 15, 'decrypt'), 'decrypt');
    expect(back.result.summary).toBe('The plaintext is hello.');
    for (const step of back.steps) expect(step.a11y).toMatch(/plaintext so far/);
    const out = letterTrace('additive', strip('hello', 15, 'encrypt'), 'encrypt');
    expect(out.result.summary).toBe('The ciphertext is WTAAD.');
    for (const step of out.steps) expect(step.a11y).toMatch(/ciphertext so far/);
  });

  it('uses the singular for one of something', () => {
    expect(arrayTrace(bubbleSort, [2, 1], bubbleSort.run([2, 1])).result.summary).toBe('Sorted: 1, 2. It took 1 comparison and 1 swap or move.');
    const one = bstSteps('insert 5');
    expect(structureTrace(bst, one.ops, one.steps).result.summary).toBe('1 operation carried out in 1 step.');
    const found = bstSteps('insert 5, search 5');
    expect(structureTrace(bst, found.ops, found.steps).steps.at(-1)!.a11y).toMatch(/Result: found\.$/);
  });

  it('making a trace twice gives the same trace', () => {
    expect(arrayTrace(bubbleSort, sortValues, bubbleSort.run(sortValues))).toEqual(traces[0][1]);
    expect(structureTrace(bst, tree.ops, bst.run(tree.ops))).toEqual(traces[2][1]);
  });
});
