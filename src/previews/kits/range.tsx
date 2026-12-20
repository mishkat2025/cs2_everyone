// The previews for the trees and range-query structures: the trie, the tree traversals, the max-heap, the
// segment tree, the Fenwick tree and the sparse table. Each one runs the same step generator its page plays,
// on a small fixed input, and draws every step small.

import { lowbit, runFenwick, type FenState } from '../../packs/range/fenwick';
import type { Command } from '../../packs/range/input';
import { runHeap } from '../../packs/range/maxHeap';
import type { Tone as RangeTone } from '../../packs/range/parts';
import { runSegmentTree } from '../../packs/range/segmentTree';
import { runSparseTable, type SparseTone } from '../../packs/range/sparseTable';
import { runTraversals } from '../../packs/range/traversal';
import { runTrie } from '../../packs/range/trie';
import type { Op } from '../../structures/types';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, HEIGHT, Label, Line, PAD, WIDTH, slots, stroke, type Tone } from '../parts';

export const ids = ['trie', 'tree-traversals', 'max-heap', 'segment-tree', 'fenwick-tree', 'sparse-table'];

// ---------- The fixed inputs ----------

/** Two short words with the same first letter: the second one reuses the "a" and branches off below it. */
export const TRIE_WORDS = ['at', 'an'];
/** Five values that make a tree three levels deep, then the walk that visits them in sorted order. */
export const WALK_VALUES = [4, 2, 5, 1, 3];
export const WALK_ORDER = 'inorder';
/** Seven single digits, a full tree of three levels, with the largest values at the bottom so every parent has to sink. */
export const HEAP_VALUES = [2, 4, 1, 5, 3, 6, 7];
/** Four values, and a range that needs one single leaf and one whole half: the two kinds of node a query uses. */
export const SEGMENT_VALUES = [3, 1, 4, 2];
export const SEGMENT_QUERY: Command = { name: 'query', args: [1, 3] };
/** Eight values, and the prefix whose index 7 = 111 in binary has the most hops: 7, then 6, then 4. */
export const FENWICK_VALUES = [3, 2, 1, 6, 5, 4, 3, 2];
export const FENWICK_PREFIX: Command = { name: 'prefix', args: [7] };
/** Four values give a table of three rows. The range holds three values, so its two stretches of two overlap. */
export const SPARSE_VALUES = [3, 1, 4, 2];
export const SPARSE_QUERY: Command = { name: 'min', args: [1, 3] };

// ---------- The frames ----------

interface TrieNode {
  id: number;
  letter: string;
  parent?: number;
  /** A word ends here. */
  end: boolean;
  tone: Tone;
  /** The edge up to the parent is part of the walk. */
  lit: boolean;
  x: number;
  y: number;
}
interface TrieFrame {
  kind: 'trie';
  nodes: TrieNode[];
}

interface WalkNode {
  value: number;
  parent?: number;
  tone: Tone;
  x: number;
  y: number;
}
interface WalkFrame {
  kind: 'walk';
  nodes: WalkNode[];
  /** The values visited so far, in visiting order. */
  output: number[];
}

interface HeapFrame {
  kind: 'heap';
  /** Always in the order of their ids, so a value keeps its box while it moves. `place` is its array index. */
  items: { id: number; value: number; tone: Tone; place: number }[];
}

interface SegmentFrame {
  kind: 'segment';
  /** How many array positions there are. */
  size: number;
  nodes: { id: number; l: number; r: number; depth: number; sum?: number; tone: Tone }[];
  query?: { l: number; r: number };
}

interface FenwickFrame {
  kind: 'fenwick';
  /** The tone of tree[1] ... tree[n], stored from index 0. */
  bars: Tone[];
  /** The tone of a[1] ... a[n], stored from index 0. */
  cells: Tone[];
  /** The running sum of the prefix loop. */
  sum?: number;
}

interface SparseFrame {
  kind: 'sparse';
  /** rows[k][i] is the minimum of the 2^k values from position i, or undefined before it is written. */
  rows: (number | undefined)[][];
  tones: Tone[][];
}

export type RangeFrame = TrieFrame | WalkFrame | HeapFrame | SegmentFrame | FenwickFrame | SparseFrame;

/** The pack's own words for what a step does to a shape, as the colours the previews share. */
const toneOf: Record<RangeTone, Tone> = {
  idle: 'idle',
  waiting: 'plain',
  look: 'look',
  path: 'accent',
  done: 'done',
  changed: 'move',
  skip: 'faint',
  output: 'cipher',
};
/** The sparse table's two stretches are both "being read", so both are yellow here. */
const sparseToneOf: Record<SparseTone, Tone> = {
  idle: 'idle',
  waiting: 'plain',
  look: 'look',
  changed: 'move',
  done: 'done',
  first: 'look',
  second: 'look',
};

/** Spreads columns evenly across the picture, centred, never further apart than `most`. */
function across(columns: number[], most: number, margin: number) {
  const low = Math.min(...columns);
  const span = Math.max(...columns) - low;
  const step = span === 0 ? 0 : Math.min(most, (WIDTH - 2 * margin) / span);
  return (column: number) => WIDTH / 2 + (column - low - span / 2) * step;
}

function trieFrames(): TrieFrame[] {
  const ops: Op[] = TRIE_WORDS.map((text) => ({ name: 'insert', text }));
  const steps = runTrie(ops);
  // Only inserts, so the last step holds every node: each one is drawn where it ends up, from the moment it is made.
  const last = steps[steps.length - 1].state;
  const x = across(last.nodes.map((node) => node.column), 24, PAD + 7);
  const levels = Math.max(...last.nodes.map((node) => node.level), 1);
  const at = new Map(last.nodes.map((node) => [node.id, { x: x(node.column), y: 11 + (node.level * 32) / levels }]));
  return sample(
    steps.map((step): TrieFrame => ({
      kind: 'trie',
      nodes: step.state.nodes.map((node) => ({
        id: node.id,
        letter: node.letter,
        parent: node.parent,
        end: node.end,
        tone: toneOf[node.tone],
        lit: node.lit,
        ...at.get(node.id)!,
      })),
    })),
  );
}

function walkFrames(): WalkFrame[] {
  const ops: Op[] = [...WALK_VALUES.map((value) => ({ name: 'insert', value })), { name: WALK_ORDER }];
  // The preview shows the walk, not the building of the tree: only the steps of the last operation.
  const steps = runTraversals(ops).filter((step) => step.op === ops.length - 1);
  // Of those, the first, each one that visits a node, and the last.
  const kept = steps.filter((step, i) => i === 0 || i === steps.length - 1 || step.state.output.length > steps[i - 1].state.output.length);
  const x = across(steps[0].state.nodes.map((node) => node.column), 14, PAD + 6);
  const levels = Math.max(...steps[0].state.nodes.map((node) => node.level), 1);
  return sample(
    kept.map((step): WalkFrame => ({
      kind: 'walk',
      nodes: step.state.nodes.map((node) => ({
        value: node.value,
        parent: node.parent,
        tone: toneOf[node.tone],
        x: x(node.column),
        y: 11 + (node.level * 20) / levels,
      })),
      output: step.state.output,
    })),
  );
}

function heapFrames(): HeapFrame[] {
  // No commands: the preview is the build, where the unsorted array becomes a heap.
  const trace = runHeap(HEAP_VALUES, []);
  return sample([trace.start, ...trace.steps.map((step) => step.state)]).map((state): HeapFrame => ({
    kind: 'heap',
    items: state.items.map((item, place) => ({ id: item.id, value: item.value, tone: toneOf[item.tone], place })).sort((a, b) => a.id - b.id),
  }));
}

function segmentFrames(): SegmentFrame[] {
  const { steps } = runSegmentTree(SEGMENT_VALUES, [SEGMENT_QUERY]);
  // The preview starts from the finished tree (the last step of the build) and plays the query.
  const built = steps.filter((step) => step.op === -1);
  const asked = steps.filter((step) => step.op === 0);
  return sample([built[built.length - 1], ...asked]).map((step): SegmentFrame => ({
    kind: 'segment',
    size: step.state.values.length,
    nodes: step.state.nodes.map((node) => ({ id: node.id, l: node.l, r: node.r, depth: node.depth, sum: node.sum, tone: toneOf[node.tone] })),
    query: step.state.query,
  }));
}

function fenwickFrames(): FenwickFrame[] {
  const { steps } = runFenwick(FENWICK_VALUES, [FENWICK_PREFIX]);
  // As for the segment tree: from the finished tree, through the prefix sum.
  const built = steps.filter((step) => step.op === -1);
  const asked = steps.filter((step) => step.op === 0);
  const frameOf = (state: FenState): FenwickFrame => ({
    kind: 'fenwick',
    bars: state.bars.slice(1).map((tone) => toneOf[tone]),
    cells: state.cells.map((tone) => toneOf[tone]),
    sum: state.sum,
  });
  const all = [built[built.length - 1], ...asked].map((step) => frameOf(step.state));
  // A hop to the next index changes nothing this small picture shows, so a step that draws the same as the one
  // before it is left out.
  return sample(all.filter((frame, i) => i === 0 || JSON.stringify(frame) !== JSON.stringify(all[i - 1])));
}

function sparseFrames(): SparseFrame[] {
  const trace = runSparseTable(SPARSE_VALUES, [SPARSE_QUERY]);
  return sample([trace.start, ...trace.steps.map((step) => step.state)]).map((state): SparseFrame => ({
    kind: 'sparse',
    rows: state.rows,
    tones: state.tones.map((row) => row.map((tone) => sparseToneOf[tone])),
  }));
}

const makers: Record<string, () => RangeFrame[]> = {
  trie: trieFrames,
  'tree-traversals': walkFrames,
  'max-heap': heapFrames,
  'segment-tree': segmentFrames,
  'fenwick-tree': fenwickFrames,
  'sparse-table': sparseFrames,
};

function frames(id: string): RangeFrame[] | undefined {
  return Object.hasOwn(makers, id) ? makers[id]() : undefined;
}

// ---------- The drawings ----------

/** A tree of letters growing downwards. A green ring marks the node where a word ends. */
function TriePicture({ frame }: { frame: TrieFrame }) {
  const byId = new Map(frame.nodes.map((node) => [node.id, node]));
  return (
    <Canvas>
      {frame.nodes.map((node) => {
        const parent = node.parent === undefined ? undefined : byId.get(node.parent);
        return parent && <Line key={node.id} from={[parent.x, parent.y]} to={[node.x, node.y]} tone={node.lit ? 'look' : 'idle'} />;
      })}
      {frame.nodes.map((node) => (
        <g key={node.id}>
          {node.end && <circle cx={node.x} cy={node.y} r={6.5} fill="none" strokeWidth={1.2} className={`preview-fade ${stroke.done}`} />}
          {/* The root stands for the empty start of every word, so it is a small dot with no letter. */}
          {node.letter === '' ? <Dot x={node.x} y={node.y} r={3} tone={node.tone} /> : <Dot x={node.x} y={node.y} r={5} size={7} tone={node.tone} text={node.letter} />}
        </g>
      ))}
    </Canvas>
  );
}

/** A small tree on top and the visiting order below: one box is filled each time a node is visited. */
function WalkPicture({ frame }: { frame: WalkFrame }) {
  const byValue = new Map(frame.nodes.map((node) => [node.value, node]));
  // The boxes stand under the nodes' columns, left to right.
  const columns = frame.nodes.map((node) => node.x).sort((a, b) => a - b);
  return (
    <Canvas>
      {frame.nodes.map((node) => {
        const parent = node.parent === undefined ? undefined : byValue.get(node.parent);
        return parent && <Line key={node.value} from={[parent.x, parent.y]} to={[node.x, node.y]} />;
      })}
      {frame.nodes.map((node) => (
        <Dot key={node.value} x={node.x} y={node.y} r={5} size={7} tone={node.tone} text={node.value} />
      ))}
      {frame.nodes.map((_, place) => (
        <Box key={place} x={columns[place] - 5.5} y={HEIGHT - PAD - 9} w={11} h={9} size={7} tone={place < frame.output.length ? 'cipher' : 'faint'} text={frame.output[place]} />
      ))}
    </Canvas>
  );
}

/** Where array index `place` sits when the array is drawn as a complete tree. */
function heapPlace(place: number) {
  const level = Math.floor(Math.log2(place + 1));
  const inLevel = place + 1 - 2 ** level;
  return { x: 4 + ((inLevel + 0.5) * (WIDTH - 8)) / 2 ** level, y: 12 + level * 16 };
}

/** The array drawn as a tree. A value keeps its box, so a swap is two boxes gliding past each other. */
function HeapPicture({ frame }: { frame: HeapFrame }) {
  return (
    <Canvas>
      {frame.items.slice(1).map((_, i) => {
        const child = heapPlace(i + 1);
        const parent = heapPlace(Math.floor(i / 2));
        return <Line key={i} from={[parent.x, parent.y]} to={[child.x, child.y]} />;
      })}
      {frame.items.map((item) => {
        const at = heapPlace(item.place);
        return <Box key={item.id} w={12} h={10} tone={item.tone} text={item.value} slide={{ x: at.x - 6, y: at.y - 5 }} />;
      })}
    </Canvas>
  );
}

/** Each node is a box as wide as the stretch of the array it adds up, the root on top. A line marks the range asked about. */
function SegmentPicture({ frame }: { frame: SegmentFrame }) {
  const column = slots(frame.size);
  const right = (i: number) => column.x(i) + column.width;
  return (
    <Canvas>
      {frame.nodes.map((node) => (
        <Box key={node.id} x={column.x(node.l)} y={PAD + node.depth * 13} w={right(node.r) - column.x(node.l)} h={11} tone={node.tone} text={node.sum} />
      ))}
      {frame.query && <Line from={[column.x(frame.query.l) + 1, HEIGHT - PAD - 2]} to={[right(frame.query.r) - 1, HEIGHT - PAD - 2]} tone="plain" width={2} />}
    </Canvas>
  );
}

/**
 * Each tree cell is a bar over the positions it adds up: the longest on top. Below is the array. A prefix sum
 * lights a few bars that together cover the prefix, and the running sum counts up beside them.
 */
function FenwickPicture({ frame }: { frame: FenwickFrame }) {
  const n = frame.bars.length;
  const column = slots(n, 1);
  const right = (i: number) => column.x(i) + column.width;
  const top = Math.floor(Math.log2(n));
  const rowY = (low: number) => PAD + (top - Math.log2(low)) * 10;
  return (
    <Canvas>
      {frame.bars.map((tone, i) => {
        // Cell i + 1 covers the last lowbit(i + 1) positions up to its own.
        const low = lowbit(i + 1);
        return <Box key={i} x={column.x(i + 1 - low)} y={rowY(low)} w={right(i) - column.x(i + 1 - low)} h={8} tone={tone} />;
      })}
      {frame.cells.map((tone, i) => (
        <Box key={i} x={column.x(i)} y={HEIGHT - PAD - 4} w={column.width} h={4} tone={tone} />
      ))}
      {/* The second row's bar covers only the left half, so the right half of that row is free for the sum. */}
      {frame.sum !== undefined && <Label x={(column.x(n / 2) + right(n - 1)) / 2} y={rowY(n / 2) + 7} text={frame.sum} tone="done" />}
    </Canvas>
  );
}

/** The table, one row per stretch length: row 0 is the array, and each row above it is shorter by half a stretch. */
function SparsePicture({ frame }: { frame: SparseFrame }) {
  const column = slots(frame.rows[0].length);
  return (
    <Canvas>
      {frame.rows.map((row, k) =>
        row.map((value, i) => (
          <Box key={`${k} ${i}`} x={column.x(i)} y={PAD + 1 + k * 14} w={column.width} h={12} tone={value === undefined ? 'faint' : frame.tones[k][i]} text={value} />
        )),
      )}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const shown = frame as RangeFrame;
  switch (shown.kind) {
    case 'trie':
      return <TriePicture frame={shown} />;
    case 'walk':
      return <WalkPicture frame={shown} />;
    case 'heap':
      return <HeapPicture frame={shown} />;
    case 'segment':
      return <SegmentPicture frame={shown} />;
    case 'fenwick':
      return <FenwickPicture frame={shown} />;
    case 'sparse':
      return <SparsePicture frame={shown} />;
  }
}

// At rest the finished structure shows, with the answer marked: a half-built one says less about what it is.
export const kit: PreviewKit = { frames, Picture, rest: 'last' };
