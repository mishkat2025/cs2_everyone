// Tests for the hashing pack. Each topic is checked against a textbook
// example or an answer worked out independently, then every page is drawn.
// The code samples were compiled and run outside the repository, in all four
// languages, on the same operations, and their output matched these answers.

import { renderToString } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { parseCode } from '../../dsa/code';
import { parseOps, type Structure } from '../../structures/types';
import { chainKeys, runChaining, type ChainState } from './chaining';
import { chaining } from './chainingPage';
import { chainingPseudocode, chainingSources } from './chainingCode';
import { topics } from './index';
import { clusters, probeText, runProbing, type ProbeState } from './probing';
import { probing } from './probingPage';
import { probingPseudocode, probingSources } from './probingCode';
import { bitsOf, falsePositiveRate, fnv1a, hashOf, mix, parseBloomOps, runBloom } from './bloom';
import { BitPicture } from './BloomPage';
import { bloomPseudocode, bloomSources } from './bloomCode';
import { countSets, runUnionFind, type UfState } from './unionFind';
import { layoutForest, unionFind } from './unionFindPage';
import { unionFindPseudocode, unionFindSources } from './unionFindCode';
import { applySetAction, bucketsOf, hashParts, parseItems, runDedupe } from './hashSet';
import { hashSetPseudocode, hashSetSources } from './hashSetCode';

/** Carries out the operations and returns the steps. */
function play(structure: Structure, text: string) {
  const { ops, error } = parseOps(text, structure.operations);
  if (!ops) throw new Error(error);
  return structure.run(ops);
}

/** What the operations gave back, one entry per operation that returned something. */
function results(structure: Structure, text: string) {
  const latest = new Map<number, string>();
  for (const step of play(structure, text)) if (step.result) latest.set(step.op, step.result);
  return [...latest.values()];
}

/** Every "@@N" marker in every language points at a real pseudocode line, and every language marks the same lines. */
function checkMarkers(sources: Record<string, string>, pseudocode: string[]) {
  const sets = Object.values(sources).map((source) => {
    const marked = new Set(parseCode(source).flatMap((line) => (line.step === undefined ? [] : [line.step])));
    for (const n of marked) expect(n).toBeLessThan(pseudocode.length);
    return [...marked].sort((a, b) => a - b).join(',');
  });
  expect(new Set(sets).size).toBe(1);
}

/** A tiny seeded random number generator, so the random tests repeat exactly. */
function seeded(seed: number) {
  return () => (seed = (seed * 48271) % 2147483647) / 2147483647;
}

describe('hash table with chaining', () => {
  it('matches CLRS exercise 11.2-2: m = 9, h(k) = k mod 9, new keys at the front of the chain', () => {
    const keys = [5, 28, 19, 15, 20, 33, 12, 17, 10];
    const steps = runChaining(
      keys.map((value) => ({ name: 'insert', value })),
      { size: 9, maxLoad: 1, maxSize: 23 },
    );
    expect(chainKeys(steps.at(-1)!.state)).toEqual([[], [10, 19, 28], [20], [12], [], [5], [33, 15], [], [17]]);
  });

  it('gives the same answers as the four code samples', () => {
    // These lines are what the Python, Java, C++ and C samples printed for the same operations.
    const text = 'insert 12, insert 7, insert 22, insert 15, insert 3, search 12, search 8, insert 9, delete 7, search 12, delete 50';
    expect(results(chaining, text).filter((r) => !r.startsWith('insert'))).toEqual([
      'search 12: found',
      'search 8: not found',
      'delete 7: removed',
      'search 12: found',
      'delete 50: not found',
    ]);
    const last = play(chaining, text).at(-1)!.state as ChainState;
    expect(chainKeys(last)).toEqual([[22], [12], [], [3], [15], [], [], [], [], [9], []]);
  });

  it('grows from 5 to 11 to 23 buckets when the load factor passes 1', () => {
    const sizes = [5, 6, 11, 12].map((n) => {
      const text = Array.from({ length: n }, (_, i) => `insert ${i * 3 + 1}`).join(', ');
      return (play(chaining, text).at(-1)!.state as ChainState).buckets.length;
    });
    expect(sizes).toEqual([5, 11, 11, 23]);
    // After growing, every key sits in bucket key mod 23.
    const text = 'insert 31, insert 4, insert 17, insert 26, insert 8, insert 42, insert 13, insert 55, insert 70, insert 2, insert 64, insert 39';
    const last = play(chaining, text).at(-1)!.state as ChainState;
    chainKeys(last).forEach((chain, b) => chain.forEach((key) => expect(key % 23).toBe(b)));
    expect(chainKeys(last).flat().sort((a, b) => a - b)).toEqual([2, 4, 8, 13, 17, 26, 31, 39, 42, 55, 64, 70]);
  });

  it('agrees with a JavaScript Set on random operations', () => {
    const random = seeded(7);
    for (let round = 0; round < 50; round++) {
      const ops = Array.from({ length: 24 }, () => ({ name: ['insert', 'insert', 'search', 'delete'][Math.floor(random() * 4)], value: Math.floor(random() * 40) }));
      const model = new Set<number>();
      const latest = new Map<number, string>();
      const steps = runChaining(ops);
      for (const step of steps) if (step.result) latest.set(step.op, step.result);
      ops.forEach((op, i) => {
        const result = latest.get(i)!;
        if (op.name === 'insert') expect(result.endsWith('already there')).toBe(model.has(op.value));
        if (op.name === 'search') expect(result.endsWith(': found')).toBe(model.has(op.value));
        if (op.name === 'delete') expect(result.endsWith('removed')).toBe(model.has(op.value));
        if (op.name === 'insert') model.add(op.value);
        if (op.name === 'delete') model.delete(op.value);
      });
      const final = chainKeys(steps.at(-1)!.state);
      expect(final.flat().sort((a, b) => a - b)).toEqual([...model].sort((a, b) => a - b));
      final.forEach((chain, b) => chain.forEach((key) => expect(key % final.length).toBe(b)));
    }
  });

  it('counts comparisons and reports keys that are missing or repeated', () => {
    const steps = play(chaining, 'insert 5, insert 10, insert 15, insert 20, search 5');
    expect((steps.at(-1)!.state as ChainState).comparisons).toBe(4);
    expect(results(chaining, 'insert 6, insert 11, insert 6')).toEqual(['insert 6: added to bucket 1', 'insert 11: added to bucket 1', 'insert 6: already there']);
  });

  it('has code markers that line up with the pseudocode', () => {
    checkMarkers(chainingSources, chainingPseudocode);
  });
});

describe('hash table with linear probing', () => {
  const last = (text: string) => play(probing, text).at(-1)!.state as ProbeState;

  it('matches Weiss, figure 5.11: 89, 18, 49, 58, 69 into 10 slots', () => {
    expect(probeText(last('insert 89, insert 18, insert 49, insert 58, insert 69'))).toBe('49 58 69 . . . . . 18 89');
  });

  it('matches CLRS exercise 11.4-1: m = 11, h(k) = k mod 11', () => {
    const keys = [10, 22, 31, 4, 15, 28, 17, 88, 59];
    const steps = runProbing(keys.map((value) => ({ name: 'insert', value })), 11);
    expect(probeText(steps.at(-1)!.state)).toBe('22 88 . . 4 15 28 17 59 31 10');
  });

  it('gives the same answers as the four code samples', () => {
    // What the Python, Java, C++ and C samples printed for the same operations.
    const a = 'insert 89, insert 18, insert 49, insert 58, insert 69, search 69, delete 49, search 69, insert 9, search 39';
    expect(results(probing, a).filter((r) => r.startsWith('search'))).toEqual(['search 69: slot 2', 'search 69: slot 2', 'search 39: not found']);
    expect(probeText(last(a))).toBe('9 58 69 . . . . . 18 89');
    const b = 'insert 0, insert 1, insert 2, insert 3, insert 4, insert 5, insert 6, insert 7, insert 8, insert 9, insert 10, delete 3, insert 13, insert 23, search 23, search 13, delete 13, search 4';
    expect(results(probing, b).filter((r) => r.includes('full') || r.startsWith('search'))).toEqual([
      'insert 10: table full',
      'insert 23: table full',
      'search 23: not found',
      'search 13: slot 3',
      'search 4: slot 4',
    ]);
    expect(probeText(last(b))).toBe('0 1 2 T 4 5 6 7 8 9');
  });

  it('counts probes: 58 needs four, and a search walks past a tombstone', () => {
    const steps = play(probing, 'insert 89, insert 18, insert 49, insert 58');
    expect((steps.at(-1)!.state as ProbeState).probes).toBe(4);
    const after = play(probing, 'insert 89, insert 18, insert 49, insert 58, insert 69, delete 49, search 69');
    expect((after.at(-1)!.state as ProbeState).probes).toBe(4);
    expect(after.at(-1)!.result).toBe('search 69: slot 2');
  });

  it('shows the search that goes wrong without tombstones, and the duplicate it causes', () => {
    const steps = play(probing, 'insert 89, insert 18, insert 49, insert 58, insert 69, erase 49, search 69, insert 69');
    const latest = results(probing, 'insert 89, insert 18, insert 49, insert 58, insert 69, erase 49, search 69, insert 69');
    expect(latest.slice(-3)).toEqual(['erase 49: slot 0 emptied', 'search 69: not found (wrong)', 'insert 69: placed twice (wrong)']);
    expect(steps.filter((step) => step.error)).toHaveLength(2);
    // The tombstone version of the same thing finds 69 and keeps one copy.
    expect(results(probing, 'insert 89, insert 18, insert 49, insert 58, insert 69, delete 49, search 69, insert 69').slice(-2)).toEqual([
      'search 69: slot 2',
      'insert 69: already there',
    ]);
  });

  it('finds the clusters, including one that wraps round the end', () => {
    expect(clusters(last('insert 89, insert 18, insert 49, insert 58, insert 69').slots)).toEqual([{ start: 8, length: 5 }]);
    expect(clusters(last('insert 1, insert 2, insert 5, insert 7, insert 17').slots)).toEqual([
      { start: 1, length: 2 },
      { start: 5, length: 1 },
      { start: 7, length: 2 },
    ]);
    expect(clusters(emptyStructureSlots(10))).toEqual([]);
  });

  it('agrees with a JavaScript Set on random operations, and every key stays reachable', () => {
    const random = seeded(11);
    for (let round = 0; round < 60; round++) {
      const ops = Array.from({ length: 24 }, () => ({ name: ['insert', 'insert', 'search', 'delete'][Math.floor(random() * 4)], value: Math.floor(random() * 60) }));
      const model = new Set<number>();
      const latest = new Map<number, string>();
      const steps = runProbing(ops);
      for (const step of steps) if (step.result) latest.set(step.op, step.result);
      ops.forEach((op, i) => {
        const result = latest.get(i)!;
        const full = result.endsWith('table full');
        if (op.name === 'insert') expect(result.endsWith('already there')).toBe(model.has(op.value));
        if (op.name === 'search') expect(!result.endsWith('not found')).toBe(model.has(op.value));
        if (op.name === 'delete') expect(result.includes('tombstone')).toBe(model.has(op.value));
        if (op.name === 'insert' && !full) model.add(op.value);
        if (op.name === 'delete') model.delete(op.value);
      });
      const final = steps.at(-1)!.state.slots.filter((slot) => slot.kind === 'key').map((slot) => slot.key!);
      expect(final.sort((a, b) => a - b)).toEqual([...model].sort((a, b) => a - b));
      for (const key of model) expect(runProbing([...ops, { name: 'search', value: key }]).at(-1)!.result).toMatch(/: slot \d$/);
    }
  });

  it('has code markers that line up with the pseudocode', () => {
    checkMarkers(probingSources, probingPseudocode);
  });
});

describe('Bloom filter', () => {
  const answers = (text: string, m: number, k: number) => {
    const { ops, error } = parseBloomOps(text);
    if (!ops) throw new Error(error);
    const trace = runBloom(ops, m, k);
    const latest = new Map<number, string>();
    for (const step of trace.steps) if (step.result) latest.set(step.op, step.result);
    return { trace, results: [...latest.values()].filter((r) => r.startsWith('check')), bits: trace.steps.at(-1)!.bits.join('') };
  };

  it('uses FNV-1a with the published test vectors', () => {
    expect(fnv1a('')).toBe(0x811c9dc5);
    expect(fnv1a('a')).toBe(0xe40c292c);
    expect(fnv1a('foobar')).toBe(0xbf9cf968);
    expect(mix(0)).toBe(0);
  });

  it('matches hash values worked out separately in Python', () => {
    expect(hashOf('cat', 1)).toBe(2096041159);
    expect(hashOf('cat', 2)).toBe(3299147809);
    expect(hashOf('ant', 3)).toBe(3651809651);
    expect(hashOf('42', 1)).toBe(2234325758);
    expect(bitsOf('cat', 3, 24)).toEqual([7, 1, 15]);
    expect(bitsOf('ant', 3, 24)).toEqual([1, 2, 11]);
  });

  it('gives the same answers and bits as the four code samples', () => {
    const a = answers('add cat, add dog, add owl, add fox, add emu, check dog, check bee, check ant', 24, 3);
    expect(a.results).toEqual(['check dog: might contain (right)', 'check bee: definitely not', 'check ant: might contain (false positive)']);
    expect(a.bits).toBe('011111111001000100010100');
    const b = answers('add cat, add dog, add owl, add fox, add emu, add bee, add elk, add yak, check ant, check cow, check pig, check hen, check ram, check gnu', 16, 3);
    expect(b.results.map((r) => r.includes('might contain'))).toEqual([false, false, false, false, true, true]);
    expect(b.bits).toBe('1111111100011110');
    const c = answers('add 7, add 42, add owl, add 19, add kiwi, check 7, check 42, check owl, check 19, check kiwi, check 8, check strawberry', 32, 4);
    expect(c.results.map((r) => r.includes('might contain'))).toEqual([true, true, true, true, true, false, true]);
    expect(c.bits).toBe('00101000100011001101111010101110');
    expect(answers('add cat, add dog, add owl, check dog, check bee, check ant, check zebra123', 24, 1).bits).toBe('001000010000000000000100');
  });

  it('never gives a false negative, and counts its false positives', () => {
    const random = seeded(3);
    const pool = Array.from({ length: 60 }, (_, i) => (i % 2 ? `w${i}` : String(i * 7)));
    for (let round = 0; round < 40; round++) {
      const ops = Array.from({ length: 24 }, () => `${random() < 0.5 ? 'add' : 'check'} ${pool[Math.floor(random() * pool.length)]}`).join(', ');
      for (const [m, k] of [[16, 2], [24, 3], [32, 4]]) {
        const { trace } = answers(ops, m, k);
        const added = new Set<string>();
        const parsed = parseBloomOps(ops).ops!;
        let falsePositives = 0;
        parsed.forEach((op, i) => {
          if (op.name === 'add') added.add(op.item);
          else {
            const verdict = trace.steps.filter((step) => step.op === i).at(-1)!.verdict;
            const allSet = bitsOf(op.item, k, m).every((bit) => trace.steps.filter((step) => step.op === i).at(-1)!.bits[bit] === 1);
            if (added.has(op.item)) expect(verdict).toBe('right');
            else expect(verdict).toBe(allSet ? 'false-positive' : 'definitely-not');
            if (verdict === 'false-positive') falsePositives++;
          }
        });
        expect(trace.steps.at(-1)!.falsePositives).toBe(falsePositives);
      }
    }
  });

  it('says a bit that was already 1 stays 1, and draws it blue, not green', () => {
    // With 24 bits and 3 hashes, ant's first bit (1) was already set by cat.
    const { trace } = answers('add cat, add ant', 24, 3);
    const step = trace.steps.find((s) => s.item === 'ant' && s.hashes.length === 1)!;
    expect(step.hashes[0]).toMatchObject({ bit: 1, kind: 'already' });
    expect(step.note).toMatch(/bit 1, which is already 1 \(set by cat\)\. It stays 1/);
    const html = renderToString(<BitPicture step={step} m={24} />);
    // Bit 1 keeps the blue fill of a 1; no bit is green, because this hash set nothing new.
    expect(html).not.toMatch(/fill="var\(--done\)"/);
  });

  it('estimates the false-positive rate with (1 − e^(−kn/m))^k', () => {
    expect(falsePositiveRate(0, 3, 24)).toBe(0);
    expect(falsePositiveRate(5, 3, 24)).toBeCloseTo(0.1003751381786711, 12);
    // More bits, fewer false positives.
    expect(falsePositiveRate(8, 3, 32)).toBeLessThan(falsePositiveRate(8, 3, 16));
  });

  it('reads operations and explains bad ones', () => {
    expect(parseBloomOps('ADD Cat, check 42').ops).toEqual([
      { name: 'add', item: 'cat' },
      { name: 'check', item: '42' },
    ]);
    for (const bad of ['', 'add', 'add cat dog', 'remove cat', 'add abcdefghijklm', 'check c-t']) expect(parseBloomOps(bad).error).toBeTruthy();
    expect(parseBloomOps(Array(25).fill('add a').join(', ')).error).toMatch(/at most/);
  });

  it('has code markers that line up with the pseudocode', () => {
    checkMarkers(bloomSources, bloomPseudocode);
  });

  it('draws every step of every size', () => {
    for (const [m, k] of [[16, 3], [24, 1], [32, 4]]) {
      const { trace } = answers('add cat, add dog, add owl, check dog, check bee, check ant, add 7, check 8', m, k);
      expect(trace.steps.length).toBeGreaterThan(8);
      for (const step of trace.steps) expect(renderToString(<BitPicture step={step} m={m} />).length).toBeGreaterThan(200);
      expect(renderToString(<BitPicture step={undefined} m={m} />).length).toBeGreaterThan(200);
    }
  });
});

describe('union-find', () => {
  const last = (text: string) => play(unionFind, text).at(-1)!.state as UfState;

  it('joins by rank and compresses paths, as worked out by hand', () => {
    // union(0,1) and union(2,3) make two trees of rank 1; union(0,2) puts 2 under 0, whose rank becomes 2.
    const joined = last('union 0 1, union 2 3, union 0 2');
    expect(joined.parent).toEqual([0, 0, 0, 2, 4, 5, 6, 7, 8, 9]);
    expect(joined.rank).toEqual([2, 0, 1, 0, 0, 0, 0, 0, 0, 0]);
    // find(3) walks 3, 2, 0 and then points 3 straight at 0.
    const found = last('union 0 1, union 2 3, union 0 2, find 3');
    expect(found.parent).toEqual([0, 0, 0, 0, 4, 5, 6, 7, 8, 9]);
    expect(results(unionFind, 'union 0 1, union 2 3, union 0 2, find 3')).toContain('find 3 returns 0');
  });

  it('gives the same answers as the four code samples', () => {
    const a = 'union 0 1, union 2 3, union 0 2, union 4 5, union 6 4, union 0 4, find 3, find 5, connected 1 5, connected 7 8';
    expect(results(unionFind, a).filter((r) => !r.startsWith('union'))).toEqual(['find 3 returns 0', 'find 5 returns 0', 'connected 1 5: yes', 'connected 7 8: no']);
    expect(last(a).parent).toEqual([0, 0, 0, 0, 0, 0, 4, 7, 8, 9]);
    expect(last(a).rank).toEqual([2, 0, 1, 0, 1, 0, 0, 0, 0, 0]);
    const b = 'union 0 1, union 2 3, union 0 2, union 4 5, union 6 7, union 4 6, union 0 4, find 7, find 7, connected 7 3';
    expect(last(b).parent).toEqual([0, 0, 0, 0, 0, 4, 0, 0, 8, 9]);
    expect(last(b).rank).toEqual([3, 0, 1, 0, 2, 0, 1, 0, 0, 0]);
    const c = 'union 1 2, union 1 3, union 1 4, union 1 5, union 6 1, find 6, connected 6 2';
    expect(results(unionFind, c).slice(-2)).toEqual(['find 6 returns 1', 'connected 6 2: yes']);
    expect(last(c).parent).toEqual([0, 1, 1, 1, 1, 1, 1, 7, 8, 9]);
  });

  it('a second find from the same element takes one step after compression', () => {
    const steps = play(unionFind, 'union 0 1, union 2 3, union 0 2, union 4 5, union 6 7, union 4 6, union 0 4, find 7, find 7');
    const hops = (op: number) => (steps.filter((step) => step.op === op).at(-1)!.state as UfState).hops;
    expect(hops(7)).toBe(3);
    expect(hops(8)).toBe(1);
  });

  it('agrees with plain component labels on random operations, and keeps trees short', () => {
    const random = seeded(5);
    for (let round = 0; round < 80; round++) {
      const ops = Array.from({ length: 24 }, () => {
        const name = ['union', 'union', 'find', 'connected'][Math.floor(random() * 4)];
        return { name, value: Math.floor(random() * 10), value2: name === 'find' ? undefined : Math.floor(random() * 10) };
      });
      // The model: a label per element, relabelled on every union.
      const label = Array.from({ length: 10 }, (_, i) => i);
      const steps = runUnionFind(ops);
      const latest = new Map<number, string>();
      for (const step of steps) if (step.result) latest.set(step.op, step.result);
      ops.forEach((op, i) => {
        const a = op.value;
        const b = op.value2 ?? 0;
        if (op.name === 'union') {
          const from = label[b];
          for (let k = 0; k < 10; k++) if (label[k] === from) label[k] = label[a];
        }
        if (op.name === 'connected') expect(latest.get(i)!.endsWith('yes')).toBe(label[a] === label[b]);
      });
      const state = steps.at(-1)!.state;
      expect(countSets(state.parent)).toBe(new Set(label).size);
      const rootOf = (x: number): number => (state.parent[x] === x ? x : rootOf(state.parent[x]));
      for (let x = 0; x < 10; x++) for (let y = 0; y < 10; y++) expect(rootOf(x) === rootOf(y)).toBe(label[x] === label[y]);
      // A tree of rank r has at least 2^r elements, so no rank passes log2(10).
      for (let x = 0; x < 10; x++) expect(2 ** state.rank[x]).toBeLessThanOrEqual(10);
      expect(layoutForest(state.parent).levels - 1).toBeLessThanOrEqual(3);
    }
  });

  it('lays the forest out with every parent one level above its children', () => {
    const state = last('union 0 1, union 2 3, union 0 2, union 4 5, union 6 4');
    const { at, columns } = layoutForest(state.parent);
    state.parent.forEach((p, i) => {
      if (p !== i) expect(at[i].level).toBe(at[p].level + 1);
    });
    // A leaf is an element nobody else points at. Each leaf gets a column of its own.
    const leaves = state.parent.map((_, i) => i).filter((i) => !state.parent.some((p, j) => p === i && j !== i));
    expect(new Set(leaves.map((i) => at[i].column)).size).toBe(leaves.length);
    expect(columns).toBeLessThanOrEqual(10);
  });

  it('draws the pointers with their end points filled in', () => {
    const html = renderToString(unionFind.render(last('union 0 1, union 2 3, union 0 2, find 3')));
    expect(html).toMatch(/<line[^>]*x1="[\d.]+"[^>]*y1="[\d.]+"/);
    expect(html.match(/<circle/g)).toHaveLength(10);
  });

  it('keeps the forest picture one height on every step, so the page does not jump while playing', () => {
    const viewBox = (html: string) => html.match(/viewBox="([^"]+)"/)![1];
    const first = viewBox(renderToString(unionFind.render(undefined)));
    for (const preset of unionFind.presets) {
      for (const step of play(unionFind, preset.ops)) expect(viewBox(renderToString(unionFind.render(step.state)))).toBe(first);
    }
  });

  it('has code markers that line up with the pseudocode', () => {
    checkMarkers(unionFindSources, unionFindPseudocode);
  });
});

describe('hash set', () => {
  const unique = (text: string) => runDedupe(parseItems(text).items!);

  it('hashes a word to its letter sum and a number to itself, worked out by hand', () => {
    // c 3 + a 1 + t 20 = 24, and 24 = 3 × 7 + 3.
    expect(hashParts('cat')).toMatchObject({ total: 24, bucket: 3 });
    expect(hashParts('act').bucket).toBe(3);
    expect(hashParts('zebra')).toMatchObject({ total: 26 + 5 + 2 + 18 + 1, bucket: 52 % 7 });
    expect(hashParts('42')).toMatchObject({ total: 42, bucket: 0 });
  });

  it('gives the same answers as the four code samples', () => {
    // What the Python, Java, C++ and C samples printed for the same lists.
    expect(unique('cat, dog, cat, emu, dog, owl, act, cat').output).toEqual(['cat', 'dog', 'emu', 'owl', 'act']);
    expect(unique('4, 8, 15, 16, 23, 42, 8, 15, 4').output).toEqual(['4', '8', '15', '16', '23', '42']);
    expect(unique('dog, dog, dog, dog').output).toEqual(['dog']);
    expect(unique('cat, act, tac, god, dog, cat, 7, 14, 7, zebra').output).toEqual(['cat', 'act', 'tac', 'god', 'dog', '7', '14', 'zebra']);
  });

  it('keeps first copies in order, as an ordered filter does, on random lists', () => {
    const random = seeded(13);
    const pool = ['cat', 'act', 'dog', 'god', 'owl', 'emu', '7', '14', '21', '3'];
    for (let round = 0; round < 60; round++) {
      const items = Array.from({ length: 1 + Math.floor(random() * 16) }, () => pool[Math.floor(random() * pool.length)]);
      const trace = runDedupe(items);
      expect(trace.output).toEqual(items.filter((item, i) => items.indexOf(item) === i));
      const last = trace.steps.at(-1)!;
      // Every kept value sits in the bucket its hash names, once.
      last.buckets.forEach((chain, b) => chain.forEach((node) => expect(hashParts(node.text).bucket).toBe(b)));
      expect(last.buckets.flat().map((node) => node.text).sort()).toEqual([...trace.output].sort());
      expect(last.marks.filter((mark) => mark === 'repeat')).toHaveLength(items.length - trace.output.length);
    }
  });

  it('counts the comparisons made inside one bucket', () => {
    // cat (empty bucket), act (compares with cat), tac (with act, cat), cat (with tac, act, cat: found at the third).
    expect(unique('cat, act, tac, cat').steps.at(-1)!.comparisons).toBe(0 + 1 + 2 + 3);
  });

  it('adds, looks up and removes one value at a time', () => {
    expect(applySetAction(['cat'], 'add', 'act')).toMatchObject({ values: ['cat', 'act'], bucket: 3 });
    expect(applySetAction(['cat'], 'add', 'cat').values).toEqual(['cat']);
    expect(applySetAction(['cat', 'dog'], 'contains', 'dog').found).toBe(true);
    expect(applySetAction(['cat', 'dog'], 'contains', 'god').found).toBe(false);
    expect(applySetAction(['cat', 'dog'], 'remove', 'cat').values).toEqual(['dog']);
    expect(applySetAction(['dog'], 'remove', 'cat').values).toEqual(['dog']);
    expect(bucketsOf(['cat', 'act', 'dog'])[3]).toEqual(['act', 'cat']);
  });

  it('reads lists and explains bad ones', () => {
    expect(parseItems('Cat, 007 dog').items).toEqual(['cat', '7', 'dog']);
    for (const bad of ['', ' , ', 'c-t', 'abcdefghijk', '1000', Array(17).fill('a').join(',')]) expect(parseItems(bad).error).toBeTruthy();
  });

  it('opens with a run of a sensible length', () => {
    const n = unique('cat, dog, cat, emu, dog, owl, act, cat').steps.length;
    expect(n).toBeGreaterThanOrEqual(10);
    expect(n).toBeLessThanOrEqual(120);
  });

  it('has code markers that line up with the pseudocode', () => {
    checkMarkers(hashSetSources, hashSetPseudocode);
  });
});

/** Empty slots, for the cluster test. */
const emptyStructureSlots = (n: number) => Array.from({ length: n }, () => ({ kind: 'empty' as const }));

describe.each([chaining, probing, unionFind].map((structure) => [structure.id, structure] as const))('structure %s', (_id, structure) => {
  it('draws every step of every example, each with a note', () => {
    for (const preset of structure.presets) {
      for (const step of play(structure, preset.ops)) {
        expect(step.note.length).toBeGreaterThan(20);
        expect(renderToString(structure.render(step.state)).length).toBeGreaterThan(200);
      }
    }
    expect(renderToString(structure.render(undefined)).length).toBeGreaterThan(200);
  });

  it('opens with a run of a sensible length', () => {
    const n = play(structure, structure.defaultOps).length;
    expect(n).toBeGreaterThanOrEqual(10);
    expect(n).toBeLessThanOrEqual(120);
  });

  it('parses every preset', () => {
    for (const preset of structure.presets) expect(parseOps(preset.ops, structure.operations).error).toBeUndefined();
  });
});

describe.each(topics.map((topic) => [topic.id, topic] as const))('page %s', (_id, topic) => {
  it('draws', () => {
    expect(renderToString(topic.render()).length).toBeGreaterThan(200);
  });

  it('has a short summary and sits under Hashing and sets', () => {
    expect(topic.group).toBe('Hashing and sets');
    expect(topic.summary.length).toBeLessThanOrEqual(180);
  });
});
