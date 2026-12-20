import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { bitsOf, runBloom } from '../../packs/hashing/bloom';
import { chainKeys, runChaining } from '../../packs/hashing/chaining';
import { hashParts, runDedupe } from '../../packs/hashing/hashSet';
import { PROBE_SIZE, probeText, runProbing, type ProbeState } from '../../packs/hashing/probing';
import { UF_SIZE, countSets, runUnionFind } from '../../packs/hashing/unionFind';
import { MAX_FRAMES } from '../index';
import { BLOOM, CHAIN_OPS, PROBE_OPS, SET_ITEMS, UF_OPS, UF_SHOWN, ids, kit, type HashingFrame } from './hashing';

const framesOf = <K extends HashingFrame['kind']>(id: string, kind: K) => {
  const frames = kit.frames(id) as HashingFrame[];
  for (const frame of frames) expect(frame.kind).toBe(kind);
  return frames as Extract<HashingFrame, { kind: K }>[];
};

describe('the hashing kit', () => {
  it('draws the five hashing topics and nothing else', () => {
    expect(ids).toEqual(['hash-table-chaining', 'hash-table-probing', 'bloom-filter', 'union-find', 'hash-set']);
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

describe('the pictures come from the topics\' own steps', () => {
  it('hash-table-chaining: starts empty, shows every step, and ends with the table\'s own chains', () => {
    const frames = framesOf('hash-table-chaining', 'chain');
    expect(frames[0].buckets.flat()).toEqual([]);
    const last = frames[frames.length - 1];
    const own = runChaining(CHAIN_OPS);
    const end = own[own.length - 1];
    expect(last.buckets.map((chain) => chain.map((node) => node.key))).toEqual(chainKeys(end.state));
    // 3 and 8 share bucket 3, the newer one in front.
    expect(chainKeys(end.state)).toEqual([[], [6], [], [8, 3], []]);
    expect(end.result).toBe('insert 8: added to bucket 3');
    expect(last.buckets.flat().filter((node) => node.state === 'new').map((node) => node.key)).toEqual([8]);
    expect(last.bucket).toBe(8 % last.buckets.length);
    // Nothing is cut: one frame for the empty table and one for each of the table's own steps, in order.
    expect(frames).toHaveLength(own.length + 1);
    own.forEach((step, i) => expect(frames[i + 1].buckets).toEqual(step.state.buckets));
    // Each key is seen arriving (green) in the bucket that key mod 5 picks, and 8 is compared with 3 first.
    for (const key of [6, 3, 8]) expect(frames.some((frame) => frame.buckets[key % 5].some((node) => node.key === key && node.state === 'new'))).toBe(true);
    expect(frames.some((frame) => frame.buckets[3].some((node) => node.key === 3 && node.state === 'active'))).toBe(true);
  });

  it('hash-table-probing: starts empty, and ends with the three keys in a row from their shared home slot', () => {
    const frames = framesOf('hash-table-probing', 'probe');
    expect(frames[0].slots.every((slot) => slot.kind === 'empty')).toBe(true);
    expect(frames[0].key).toBeUndefined();
    const last = frames[frames.length - 1];
    const own = runProbing(PROBE_OPS);
    const end = own[own.length - 1];
    expect(probeText({ slots: last.slots } as ProbeState)).toBe(probeText(end.state));
    expect(probeText(end.state)).toBe('. . . 13 23 33 . . . .');
    expect(last.slots).toHaveLength(PROBE_SIZE);
    // The last key stands over the slot the table itself says it went into, and that slot is marked new.
    expect(end.result).toBe('insert 33: slot 5');
    expect([last.key, last.at]).toEqual([33, 5]);
    expect(last.slots[5].state).toBe('new');
    // Every key in the run stands over a slot on its own probe path, starting at home.
    for (const frame of frames) if (frame.key !== undefined) expect(frame.at).toBeGreaterThanOrEqual(frame.key % PROBE_SIZE);
    // No two frames in a row draw the same picture, and every slot the table itself looked at is seen.
    frames.slice(1).forEach((frame, i) => expect(JSON.stringify(frame)).not.toBe(JSON.stringify(frames[i])));
    const looked = new Set(own.flatMap((step) => step.state.slots.flatMap((slot, i) => (slot.state === 'active' ? [`${step.state.key}@${i}`] : []))));
    const shown = new Set(frames.flatMap((frame) => frame.slots.flatMap((slot, i) => (slot.state === 'active' ? [`${frame.key}@${i}`] : []))));
    expect(shown).toEqual(looked);
  });

  it('bloom-filter: starts with every bit 0, and ends on the filter\'s own false positive', () => {
    const frames = framesOf('bloom-filter', 'bloom');
    expect(frames[0].bits).toEqual(Array(BLOOM.m).fill(0));
    const last = frames[frames.length - 1];
    const own = runBloom(BLOOM.ops, BLOOM.m, BLOOM.k).steps;
    const end = own[own.length - 1];
    expect(last.bits).toEqual(end.bits);
    expect(end.result).toBe('check elk: might contain (false positive)');
    expect(last.verdict).toBe('false-positive');
    expect(last.item).toBe('elk');
    // The lines go to elk's own bits, and the bits that are 1 are exactly those of the two added items.
    expect(last.hashes.map((hash) => hash.bit)).toEqual(bitsOf('elk', BLOOM.k, BLOOM.m));
    expect(last.hashes.every((hash) => hash.kind === 'one')).toBe(true);
    const set = [...new Set([...bitsOf('cat', BLOOM.k, BLOOM.m), ...bitsOf('owl', BLOOM.k, BLOOM.m)])].sort((a, b) => a - b);
    expect(last.bits.flatMap((bit, i) => (bit === 1 ? [i] : []))).toEqual(set);
    expect(end.added).toEqual(['cat', 'owl']);
  });

  it('union-find: starts with every element alone, and ends with the structure\'s own parent pointers after path compression', () => {
    const frames = framesOf('union-find', 'uf');
    expect(frames[0].parent).toEqual([0, 1, 2, 3, 4, 5]);
    const last = frames[frames.length - 1];
    const own = runUnionFind(UF_OPS);
    const end = own[own.length - 1];
    expect(last.parent).toEqual(end.state.parent.slice(0, UF_SHOWN));
    expect(end.result).toBe('find 3 returns 0');
    // 3 used to point at 2; the find pointed it straight at the root.
    expect(last.parent).toEqual([0, 0, 0, 0, 4, 5]);
    expect(last.nodes[0]).toBe('found');
    // Nothing that is cut off was ever touched: the elements not drawn are still alone.
    for (let i = UF_SHOWN; i < UF_SIZE; i++) expect(end.state.parent[i]).toBe(i);
    expect(countSets(last.parent)).toBe(countSets(end.state.parent) - (UF_SIZE - UF_SHOWN));
    for (const frame of frames) for (const parent of frame.parent) expect(parent).toBeLessThan(UF_SHOWN);
    // Every frame after the first is one of the structure's own steps, in the run's order.
    const states = own.map((step) => JSON.stringify([step.state.parent.slice(0, UF_SHOWN), step.state.nodes.slice(0, UF_SHOWN), step.state.edges, step.state.old]));
    let from = 0;
    for (const frame of frames.slice(1)) {
      const at = states.indexOf(JSON.stringify([frame.parent, frame.nodes, frame.edges, frame.old]), from);
      expect(at).toBeGreaterThanOrEqual(from);
      from = at + 1;
    }
    // The three joins are each seen being made, and so is the path compression: 3's old pointer to 2 replaced.
    expect(frames.filter((frame) => frame.old === undefined && Object.values(frame.edges).includes('new'))).toHaveLength(3);
    const compressed = frames.filter((frame) => frame.old !== undefined);
    expect(compressed).toHaveLength(1);
    expect(compressed[0].old).toEqual({ child: 3, parent: 2 });
    expect(compressed[0].edges).toEqual({ 3: 'new' });
    expect(compressed[0].parent[3]).toBe(0);
  });

  it('hash-set: starts with nothing kept, and ends with the set\'s own output, the repeat left out', () => {
    const frames = framesOf('hash-set', 'set');
    expect(frames[0].output).toEqual([]);
    expect(frames[0].items).toEqual(SET_ITEMS);
    const last = frames[frames.length - 1];
    const own = runDedupe(SET_ITEMS);
    expect(last.output).toEqual(own.output);
    expect(last.output).toEqual([...new Set(SET_ITEMS)]);
    expect(last.marks).toEqual(['kept', 'kept', 'repeat', 'kept']);
    // Each kept value sits in the bucket its own hash picks.
    last.buckets.forEach((chain, bucket) => {
      for (const node of chain) expect(hashParts(node.text).bucket).toBe(bucket);
    });
    expect(last.buckets.flat().map((node) => node.text).sort()).toEqual([...own.output].sort());
    // The picture writes each kept value in the bucket the set's own hash picked for it.
    const html = renderToString(<kit.Picture frame={last} />);
    // Each value is written once per time it is in the list, once in its bucket and once in the output.
    for (const value of own.output) expect(html.match(new RegExp(`>${value}<`, 'g'))).toHaveLength(SET_ITEMS.filter((item) => item === value).length + 2);
  });
});
