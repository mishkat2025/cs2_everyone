// The B-tree page: a 2-3-4 tree drawn as rows of key boxes joined by child
// edges. Every node shows its three slots, so a full node is easy to spot,
// and a key glides up into its parent when a node splits. The steps come
// from logic/bTree.ts.

import { motion } from 'motion/react';
import { Counter, CounterRow, Panel } from '../../components/ui';
import { Stage } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { pseudocode, sources } from './code/bTree';
import { MAX_KEYS, bTreeKeys, emptyBTree, runBTree, shape, type BState } from './logic/bTree';
import type { Mark } from './logic/tree';
import { GLIDE, SvgTag, WideSvg } from './parts';

// Sizes in the drawing's own units.
const SLOT = 38;
const PAD = 4;
const NODE_W = MAX_KEYS * SLOT + 2 * PAD;
const NODE_H = 44;
const GAP = 18;
const LEVEL = 100;
const MARGIN = 24;
const TOP = 34;

// Written out in full: the fill of a key box and the outline of a node in each state.
const keyFill: Record<Mark, string> = {
  active: 'var(--compare)',
  new: 'var(--done)',
  found: 'var(--done)',
  removed: 'var(--swap)',
};
const frameStroke: Record<Mark, string> = {
  active: 'var(--compare)',
  new: 'var(--done)',
  found: 'var(--done)',
  removed: 'var(--swap)',
};

/** Where every node goes: leaves side by side in order, each parent centred over its children. */
function layout(state: BState) {
  const byId = new Map(state.nodes.map((node) => [node.id, node]));
  const { leaves } = shape(state);
  const used = leaves.length * NODE_W + (leaves.length - 1) * GAP;
  const room = state.leaves * NODE_W + (state.leaves - 1) * GAP;
  let cursor = MARGIN + (room - used) / 2;
  const places = new Map<number, { x: number; y: number }>();
  const walk = (id: number, depth: number): number => {
    const node = byId.get(id)!;
    let x: number;
    if (node.children.length === 0) {
      x = cursor;
      cursor += NODE_W + GAP;
    } else {
      const lefts = node.children.map((child) => walk(child, depth + 1));
      x = (lefts[0] + lefts[lefts.length - 1]) / 2;
    }
    places.set(id, { x, y: TOP + depth * LEVEL });
    return x;
  };
  walk(state.root, 0);
  return { places, width: room + 2 * MARGIN, height: TOP + (state.levels - 1) * LEVEL + NODE_H + 16 };
}

function BTreeSvg({ state, label }: { state: BState; label: string }) {
  const { places, width, height } = layout(state);
  const keyPlaces: { key: number; x: number; y: number; mark?: Mark }[] = [];
  for (const node of state.nodes) {
    const place = places.get(node.id);
    if (!place) continue;
    node.keys.forEach((key, i) => keyPlaces.push({ key, x: place.x + PAD + i * SLOT, y: place.y, mark: node.keyMarks?.[key] }));
  }
  const edges: { id: number; x1: number; y1: number; x2: number; y2: number; taken: boolean }[] = [];
  for (const node of state.nodes) {
    const place = places.get(node.id);
    if (!place) continue;
    node.children.forEach((child, i) => {
      const to = places.get(child);
      if (!to) return;
      // An edge leaves from the gap between two keys: child i holds the keys between key i - 1 and key i.
      edges.push({ id: child, x1: place.x + PAD + i * SLOT, y1: place.y + NODE_H, x2: to.x + NODE_W / 2, y2: to.y, taken: node.branch === i });
    });
  }

  return (
    <WideSvg width={width} height={height} label={label}>
      {edges.map((edge) => (
        <motion.line
          key={`edge-${edge.id}`}
          initial={false}
          animate={{ x1: edge.x1, y1: edge.y1, x2: edge.x2, y2: edge.y2 }}
          transition={GLIDE}
          stroke={edge.taken ? 'var(--compare)' : 'var(--line-strong)'}
          strokeWidth={edge.taken ? 4 : 2}
          style={{ transition: 'stroke 0.2s' }}
        />
      ))}
      {state.nodes.map((node) => {
        const place = places.get(node.id);
        if (!place) return null;
        return (
          <motion.g key={`node-${node.id}`} initial={false} animate={{ x: place.x, y: place.y }} transition={GLIDE}>
            <rect
              width={NODE_W}
              height={NODE_H}
              rx={4}
              fill="var(--raised)"
              stroke={node.frame ? frameStroke[node.frame] : 'var(--line-strong)'}
              strokeWidth={node.frame ? 3.5 : 1.5}
              style={{ transition: 'stroke 0.2s' }}
            />
            {/* The three slots: empty ones are dashed, so a full node stands out. */}
            {Array.from({ length: MAX_KEYS }, (_, i) => (
              <rect
                key={i}
                x={PAD + i * SLOT + 2}
                y={5}
                width={SLOT - 4}
                height={NODE_H - 10}
                rx={2}
                fill="none"
                stroke="var(--line-strong)"
                strokeWidth={1}
                strokeDasharray={i < node.keys.length ? undefined : '3 3'}
              />
            ))}
          </motion.g>
        );
      })}
      {keyPlaces.map(({ key, x, y, mark }) => (
        <motion.g key={`key-${key}`} initial={false} animate={{ x, y }} transition={GLIDE}>
          <rect
            x={2}
            y={5}
            width={SLOT - 4}
            height={NODE_H - 10}
            rx={2}
            fill={mark ? keyFill[mark] : 'var(--sunken)'}
            stroke="var(--line-strong)"
            strokeWidth={1}
            style={{ transition: 'fill 0.2s' }}
          />
          <text
            x={SLOT / 2}
            y={NODE_H / 2}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="var(--font-mono)"
            fontSize={16}
            fontWeight={700}
            fill={mark ? 'var(--on-signal)' : 'var(--ink)'}
          >
            {key}
          </text>
        </motion.g>
      ))}
      {state.nodes.map((node) => {
        const place = places.get(node.id);
        if (!place || !node.tag) return null;
        return (
          <motion.g key={`tag-${node.id}`} initial={false} animate={{ x: place.x, y: place.y }} transition={GLIDE}>
            {/* Above the left end of the node, clear of the edge that arrives at its middle. */}
            <SvgTag x={0} y={-13} anchor="start">
              {node.tag}
            </SvgTag>
          </motion.g>
        );
      })}
    </WideSvg>
  );
}

/** Fewest levels a B-tree whose nodes hold `perNode` keys needs for n keys: each level multiplies the room by perNode + 1. */
function leastLevels(n: number, perNode: number): number {
  let levels = 0;
  let room = 0;
  while (room < n) {
    levels++;
    room = (perNode + 1) ** levels - 1;
  }
  return levels;
}

function BTreeView({ state }: { state: BState }) {
  const keys = bTreeKeys(state);
  const { levels } = shape(state);
  const label =
    keys.length === 0
      ? 'An empty 2-3-4 tree: one empty leaf.'
      : `2-3-4 tree with ${keys.length} keys in ${state.nodes.length} nodes and ${levels} levels. Keys in order: ${keys.join(', ')}.`;
  return (
    <Stage caption="Each node has room for three keys; a dashed slot is empty. A node with k keys has k + 1 children, and each child holds the keys that fall between the two parent keys on either side of its edge.">
      <div className="flex flex-col gap-5">
        <BTreeSvg state={state} label={label} />
        <CounterRow>
          <Counter label="Keys" value={keys.length} />
          <Counter label="Nodes" value={state.nodes.length} />
          <Counter label="Levels" value={keys.length === 0 ? 0 : levels} />
          <Counter label="Splits so far" value={state.splits} />
        </CounterRow>
        <Panel title="Why wide nodes">
          <p className="m-0 max-w-[72ch] text-sm leading-relaxed text-ink-2">
            {keys.length === 0 ? (
              'The tree is empty, so there is nothing to compare yet. '
            ) : (
              <>
                A binary search tree needs at least <span className="font-mono text-ink">{leastLevels(keys.length, 1)}</span> levels for these{' '}
                {keys.length} {keys.length === 1 ? 'key' : 'keys'}; this tree uses <span className="font-mono text-ink">{levels}</span>.{' '}
              </>
            )}
            On a disk, reading one node costs about as much as reading one key, so fewer levels means fewer slow reads. A database B-tree with 1000 keys
            per node stores a billion keys in just <span className="font-mono text-ink">{leastLevels(1e9, 1000)}</span> levels.
          </p>
        </Panel>
      </div>
    </Stage>
  );
}

export const bTree = defineStructure<BState>({
  id: 'b-tree',
  name: 'B-tree',
  aka: '2-3-4 tree (a B-tree of order 4)',
  summary:
    'A search tree whose nodes hold several keys and many children, so it stays very shallow. Databases and file systems use it to find data in few disk reads.',
  stats: [
    { label: 'Search, insert', value: 'O(log n)' },
    { label: 'Keys per node', value: '1 to 3' },
    { label: 'Children per node', value: '2 to 4' },
    { label: 'Leaves', value: 'all at one depth' },
    { label: 'Invented', value: '1970' },
  ],
  howItWorks: [
    'Every node holds up to three keys in sorted order. A node with k keys has k + 1 children: the first child holds everything smaller than the first key, the next child everything between the first and second key, and so on.',
    'Search starts at the root, compares x with the keys from the left until it finds a key that is not smaller, and either stops there or follows the branch at that place down. It ends at a leaf if x is missing.',
    'Insert always puts the new key into a leaf. To make sure the leaf has room, every full node met on the way down is split first: its middle key moves up into the parent and its other two keys become two separate nodes.',
    'The parent always has room for that middle key, because it was split earlier on the same walk if it was full. So a split never has to climb further up.',
    'When the root itself is full, its middle key becomes a new root. That is the only way a B-tree grows taller, and it adds one level to every path at once, so all leaves always stay at the same depth.',
    'Real B-trees in databases and file systems hold hundreds of keys per node, sized to fill one disk page. Reading a page is slow and comparing keys inside it is fast, so a tree that is only three or four levels deep finds any record in three or four reads.',
  ],
  pseudocode,
  sources,
  operations: [
    { name: 'insert', takesValue: true },
    { name: 'search', takesValue: true },
  ],
  defaultOps: 'insert 10, insert 20, insert 30, insert 40, insert 50, insert 60, insert 70, insert 25, insert 35, insert 80, search 35, search 45',
  presets: [
    { label: 'Splits on the way down', ops: 'insert 10, insert 20, insert 30, insert 40, insert 50, insert 60, insert 70, insert 25, insert 35, insert 80, search 35, search 45' },
    { label: 'Sorted input', ops: 'insert 1, insert 2, insert 3, insert 4, insert 5, insert 6, insert 7, insert 8, insert 9, insert 10, search 10' },
    { label: 'The root splits twice', ops: 'insert 50, insert 20, insert 80, insert 10, insert 30, insert 60, insert 90, insert 5, insert 15, insert 25, insert 35, insert 70, insert 95, insert 40' },
    { label: 'Search hits and misses', ops: 'insert 31, insert 12, insert 57, insert 44, insert 8, insert 70, insert 23, search 44, search 9, search 70, search 99' },
    { label: 'Repeated keys', ops: 'insert 2, insert 2, insert 1, insert 3, insert 2, insert 4, insert 2' },
  ],
  empty: emptyBTree,
  run: runBTree,
  View: BTreeView,
});
