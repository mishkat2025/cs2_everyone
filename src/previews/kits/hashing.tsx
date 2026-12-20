// The previews for the hashing topics: the two hash tables, the Bloom filter, union-find and the hash set.
// Each one runs the topic's own step function (the one its page plays) on a short fixed input and draws
// every step small.

import { runBloom, type BloomOp, type BloomStep } from '../../packs/hashing/bloom';
import { emptyChain, runChaining, type ChainNode } from '../../packs/hashing/chaining';
import { runDedupe, type DedupeStep } from '../../packs/hashing/hashSet';
import { emptyProbe, runProbing, type ProbeSlot } from '../../packs/hashing/probing';
import { emptyUf, runUnionFind, type UfState } from '../../packs/hashing/unionFind';
import type { CellState, Op } from '../../structures/types';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, Line, slots, type Tone } from '../parts';

export const ids = ['hash-table-chaining', 'hash-table-probing', 'bloom-filter', 'union-find', 'hash-set'];

/** The operations the chaining preview carries out, on the page's own five buckets. */
// 6 goes in bucket 1; 3 and 8 both belong in bucket 3, so 8 is first compared with 3 and then a chain forms.
// Three inserts make eight frames with the empty table, so no step is left out: every key is seen arriving.
export const CHAIN_OPS: Op[] = [
  { name: 'insert', value: 6 },
  { name: 'insert', value: 3 },
  { name: 'insert', value: 8 },
];

/** The operations the probing preview carries out, on the page's own ten slots. */
// All three keys have home slot 3, so the second has to step one slot along and the third two.
export const PROBE_OPS: Op[] = [
  { name: 'insert', value: 13 },
  { name: 'insert', value: 23 },
  { name: 'insert', value: 33 },
];

/** The Bloom filter preview: 16 bits and 2 hash functions, small enough to draw as one row. */
// cat and owl are added. elk was never added, but one of its bits was set by cat and the other by owl:
// a false positive, the thing a Bloom filter is known for.
export const BLOOM = {
  m: 16,
  k: 2,
  ops: [
    { name: 'add', item: 'cat' },
    { name: 'add', item: 'owl' },
    { name: 'check', item: 'elk' },
  ] as BloomOp[],
};

/** The operations the union-find preview carries out. */
// Two pairs are joined, then the pairs are joined, which leaves 3 two steps from the root. find 3 then
// points it straight at the root (path compression).
export const UF_OPS: Op[] = [
  { name: 'union', value: 0, value2: 1 },
  { name: 'union', value: 2, value2: 3 },
  { name: 'union', value: 0, value2: 2 },
  { name: 'find', value: 3 },
];
/** Union-find always has ten elements. The operations above only touch 0 to 3, so the first six are drawn. */
export const UF_SHOWN = 6;

/** The list the hash set preview removes the repeats from: the second "a" is the repeat. */
export const SET_ITEMS = ['a', 'b', 'a', 'c'];

interface ChainFrame {
  kind: 'chain';
  /** Each bucket's chain, front first. */
  buckets: ChainNode[][];
  /** The bucket being worked on. */
  bucket?: number;
}
interface ProbeFrame {
  kind: 'probe';
  slots: ProbeSlot[];
  /** The key being placed, and the slot it is looking at. */
  key?: number;
  at?: number;
}
interface BloomFrame {
  kind: 'bloom';
  bits: number[];
  item?: string;
  /** The bits this item's hashes have pointed at so far, and what each one did. */
  hashes: { bit: number; kind: BloomStep['hashes'][number]['kind'] }[];
  verdict?: BloomStep['verdict'];
}
interface UfFrame {
  kind: 'uf';
  parent: number[];
  nodes: CellState[];
  edges: UfState['edges'];
  old?: UfState['old'];
}
interface SetFrame {
  kind: 'set';
  items: string[];
  marks: DedupeStep['marks'];
  /** The list item being looked at, or -1. */
  at: number;
  buckets: DedupeStep['buckets'];
  bucket?: number;
  output: string[];
}

export type HashingFrame = ChainFrame | ProbeFrame | BloomFrame | UfFrame | SetFrame;

function chainFrames(): ChainFrame[] {
  const states = [emptyChain(), ...runChaining(CHAIN_OPS).map((step) => step.state)];
  return states.map((state) => ({ kind: 'chain', buckets: state.buckets, bucket: state.bucket }));
}

function probeFrames(): ProbeFrame[] {
  const states = [emptyProbe(), ...runProbing(PROBE_OPS).map((step) => step.state)];
  // Before its first probe a key stands over its home slot; after that, over the last slot it looked at.
  const all: ProbeFrame[] = states.map((state) => ({ kind: 'probe', slots: state.slots, key: state.key, at: state.path.length > 0 ? state.path[state.path.length - 1] : state.home }));
  // Working out a key's home slot and then finding that slot taken mark the same slot in the same way, so the
  // two steps draw the same picture. One of each such pair is dropped, so every frame shows something new.
  // With this input that leaves exactly nine frames and none has to be cut.
  return all.filter((frame, i) => i === 0 || JSON.stringify(frame) !== JSON.stringify(all[i - 1]));
}

function bloomFrames(): BloomFrame[] {
  const { steps } = runBloom(BLOOM.ops, BLOOM.m, BLOOM.k);
  const frameOf = (step: BloomStep): BloomFrame => ({
    kind: 'bloom',
    bits: step.bits,
    item: step.item,
    hashes: step.hashes.map((hash) => ({ bit: hash.bit, kind: hash.kind })),
    verdict: step.verdict,
  });
  // The first frame is the same bit array before anything was added.
  return [{ kind: 'bloom', bits: steps[0].bits.map(() => 0), hashes: [] }, ...steps.map(frameOf)];
}

function ufFrames(): UfFrame[] {
  // The run has twice as many steps as a preview has frames, and most of them only look for a root that is
  // easy to see. Kept: every step that makes or replaces a pointer, and the whole of the last operation
  // (the find), so the walk up and the path compression are both seen.
  const steps = runUnionFind(UF_OPS);
  const lastOp = UF_OPS.length - 1;
  const kept = steps.filter((step) => step.op === lastOp || step.state.old !== undefined || Object.values(step.state.edges).includes('new'));
  const states = [emptyUf(), ...kept.map((step) => step.state)];
  return states.map((state) => ({
    kind: 'uf',
    parent: state.parent.slice(0, UF_SHOWN),
    nodes: state.nodes.slice(0, UF_SHOWN),
    edges: state.edges,
    old: state.old,
  }));
}

function setFrames(): SetFrame[] {
  const trace = runDedupe(SET_ITEMS);
  return trace.steps.map((step) => ({ kind: 'set', items: trace.items, marks: step.marks, at: step.at, buckets: step.buckets, bucket: step.bucket, output: step.output }));
}

function frames(id: string): HashingFrame[] | undefined {
  if (id === 'hash-table-chaining') return sample<HashingFrame>(chainFrames());
  if (id === 'hash-table-probing') return sample<HashingFrame>(probeFrames());
  if (id === 'bloom-filter') return sample<HashingFrame>(bloomFrames());
  if (id === 'union-find') return sample<HashingFrame>(ufFrames());
  if (id === 'hash-set') return sample<HashingFrame>(setFrames());
  return undefined;
}

/** The colours the full simulations give a value: looked at, just added, just removed, found. */
const tone: Record<CellState, Tone> = {
  idle: 'idle',
  active: 'look',
  new: 'done',
  removed: 'move',
  found: 'done',
};

/** Five buckets along the bottom, each chain standing on its bucket, front nearest. A new key pushes the chain up. */
function ChainPicture({ frame }: { frame: ChainFrame }) {
  const row = slots(frame.buckets.length, 3);
  const height = 9;
  const top = (place: number) => 34 - place * (height + 3);
  const nodes = frame.buckets
    .flatMap((chain, bucket) => chain.map((node, place) => ({ node, bucket, place })))
    // Always in the same order, so each key keeps its box and can slide.
    .sort((a, b) => a.node.id - b.node.id);
  return (
    <Canvas>
      {frame.buckets.map(
        (chain, bucket) =>
          chain.length > 0 && (
            <Line key={`link${bucket}`} from={[row.x(bucket) + row.width / 2, 46]} to={[row.x(bucket) + row.width / 2, top(chain.length - 1) + height]} />
          ),
      )}
      {frame.buckets.map((_, bucket) => (
        <Box key={`bucket${bucket}`} x={row.x(bucket)} y={46} w={row.width} h={4} tone={bucket === frame.bucket ? 'look' : 'faint'} />
      ))}
      {nodes.map(({ node, bucket, place }) => (
        <Box
          key={node.id}
          w={row.width}
          h={height}
          tone={tone[node.state]}
          text={node.key}
          size={7}
          slide={{ x: row.x(bucket), y: top(place) }}
          opacity={node.state === 'removed' ? 0.6 : 1}
        />
      ))}
    </Canvas>
  );
}

/** A row of ten slots. The key being placed stands over the slot it is looking at and steps along until one is free. */
function ProbePicture({ frame }: { frame: ProbeFrame }) {
  const row = slots(frame.slots.length, 1);
  const keyWidth = 14;
  const at = frame.at ?? 0;
  // Over the slot, but never outside the picture.
  const keyLeft = Math.min(Math.max(row.x(at) + row.width / 2 - keyWidth / 2, row.x(0)), row.x(frame.slots.length - 1) + row.width - keyWidth);
  const slotTone = (slot: ProbeSlot): Tone => {
    if (slot.state !== 'idle') return tone[slot.state];
    if (slot.kind === 'key') return 'idle';
    return slot.kind === 'tomb' ? 'move' : 'faint';
  };
  return (
    <Canvas>
      {frame.slots.map((slot, i) => (
        <Box key={`slot${i}`} x={row.x(i)} y={30} w={row.width} h={14} tone={slotTone(slot)} opacity={slot.kind === 'tomb' && slot.state === 'idle' ? 0.5 : 1} />
      ))}
      <Box key="key" w={keyWidth} h={10} tone="plain" text={frame.key ?? ''} size={7} slide={{ x: keyLeft, y: 14 }} opacity={frame.key === undefined ? 0 : 1} />
    </Canvas>
  );
}

/** The item on top, a line to each bit its hashes pick, and the bit array underneath. */
function BloomPicture({ frame }: { frame: BloomFrame }) {
  const row = slots(frame.bits.length, 1);
  const middle = (bit: number) => row.x(bit) + row.width / 2;
  const hashTone = (kind: BloomFrame['hashes'][number]['kind']): Tone => (kind === 'set' ? 'done' : kind === 'zero' ? 'move' : 'look');
  const touched = new Map(frame.hashes.map((hash) => [hash.bit, hashTone(hash.kind)]));
  // Blue while it is being worked on. Red when the filter says "might contain" for an item that was never added.
  const itemTone: Tone = frame.verdict === 'false-positive' ? 'danger' : frame.verdict === 'right' ? 'done' : frame.verdict === 'definitely-not' ? 'faint' : 'plain';
  return (
    <Canvas>
      {frame.hashes.map((hash, i) => (
        <Line key={`hash${i}`} from={[40, 17]} to={[middle(hash.bit), 33]} tone={hashTone(hash.kind)} width={1} />
      ))}
      {frame.bits.map((bit, i) => (
        <Box key={`bit${i}`} x={row.x(i)} y={34} w={row.width} h={14} tone={touched.get(i) ?? (bit === 1 ? 'idle' : 'faint')} />
      ))}
      <Box key="item" x={28} y={6} w={24} h={11} tone={itemTone} text={frame.item ?? ''} size={8} opacity={frame.item === undefined ? 0 : 1} />
    </Canvas>
  );
}

/** Where each element is drawn: on a ring, so a pointer between any two of them passes no third one. */
function ufPlace(element: number, count: number): [number, number] {
  const angle = (2 * Math.PI * element) / count - Math.PI;
  return [40 + 27 * Math.cos(angle), 28 + 16 * Math.sin(angle)];
}

/** Six elements and their parent pointers. Joined sets show as linked dots; a re-pointed element shows green. */
function UfPicture({ frame }: { frame: UfFrame }) {
  const count = frame.parent.length;
  const edgeTone = (child: number): Tone => (frame.edges[child] === 'active' ? 'look' : frame.edges[child] === 'new' ? 'done' : 'idle');
  return (
    <Canvas>
      {frame.old && frame.old.child < count && frame.old.parent < count && (
        <Line key="old" from={ufPlace(frame.old.child, count)} to={ufPlace(frame.old.parent, count)} tone="move" dashed />
      )}
      {frame.parent.map((parent, child) => parent !== child && parent < count && <Line key={`edge${child}`} from={ufPlace(child, count)} to={ufPlace(parent, count)} tone={edgeTone(child)} />)}
      {frame.parent.map((_, element) => {
        const [x, y] = ufPlace(element, count);
        return <Dot key={element} x={x} y={y} r={6} tone={tone[frame.nodes[element]]} text={element} />;
      })}
    </Canvas>
  );
}

/** The list on top, the set's seven buckets in the middle, and what is kept underneath: a repeat is not copied down. */
function SetPicture({ frame }: { frame: SetFrame }) {
  const row = slots(frame.items.length, 3);
  const buckets = slots(frame.buckets.length, 2);
  const itemTone = (i: number): Tone => (frame.marks[i] === 'kept' ? 'done' : frame.marks[i] === 'repeat' ? 'move' : i === frame.at ? 'look' : 'plain');
  const bucketTone = (bucket: number): Tone => {
    const marked = frame.buckets[bucket].find((node) => node.state !== 'idle');
    if (marked) return tone[marked.state];
    if (bucket === frame.bucket) return 'look';
    return frame.buckets[bucket].length > 0 ? 'idle' : 'faint';
  };
  return (
    <Canvas>
      {frame.items.map((item, i) => (
        <Box key={`in${i}`} x={row.x(i)} y={6} w={row.width} h={11} tone={itemTone(i)} text={item} opacity={frame.marks[i] === 'repeat' ? 0.5 : 1} />
      ))}
      {/* Each bucket shows the value at the front of its chain, so the learner sees where a value went. */}
      {frame.buckets.map((chain, bucket) => (
        <Box key={`bucket${bucket}`} x={buckets.x(bucket)} y={23} w={buckets.width} h={10} tone={bucketTone(bucket)} text={chain[0]?.text} size={7} />
      ))}
      {frame.output.map((item, i) => (
        <Box key={`out${item}`} x={row.x(i)} y={38} w={row.width} h={11} tone="cipher" text={item} />
      ))}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as HashingFrame;
  if (one.kind === 'chain') return <ChainPicture frame={one} />;
  if (one.kind === 'probe') return <ProbePicture frame={one} />;
  if (one.kind === 'bloom') return <BloomPicture frame={one} />;
  if (one.kind === 'uf') return <UfPicture frame={one} />;
  return <SetPicture frame={one} />;
}

export const kit: PreviewKit = { frames, Picture };
