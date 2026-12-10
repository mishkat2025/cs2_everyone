// The LRU cache page: the hash map's entries along the top, each pointing at
// its node in the doubly linked list below, most recently used on the left.
// A node being moved or thrown out is drawn under the list. The steps come
// from logic/lru.ts.

import { Counter, CounterRow } from '../../components/ui';
import { Stage } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { pseudocode, sources } from './code/lru';
import { LRU_CAPACITY, emptyLru, runLru, type LruNode, type LruState } from './logic/lru';
import { Arrow, SvgBox, WideBox, type ArrowTone } from './parts';

// Sizes in the picture's own units.
const LEFT = 24;
const PITCH = 124;
const NODE_W = 88;
const NODE_H = 48;
const KEY_W = 56; // the key half of a map entry; the rest holds its pointer
const ENTRY_H = 40;
const MAP_Y = 14;
const LIST_Y = 150;
const OUT_Y = 252;
const HEIGHT = 312;
// The two pointers between neighbours run at different heights.
const NEXT_DY = 16;
const PREV_DY = 32;
const x = (slot: number) => LEFT + slot * PITCH;
/** How far the picture may shrink before it scrolls instead: its node text is still about 11 pixels then. */
const SHRINK = 0.65;

/** Where a box sits. Moving it with a CSS transform lets it slide when the list changes. */
const place = (slot: number, y: number) => ({ transform: `translate(${x(slot)}px, ${y}px)`, transition: 'transform 0.25s' });

interface Member {
  ref: string;
  slot: number;
}

function LruView({ state }: { state: LruState }) {
  const width = LEFT * 2 + (state.capacity + 1) * PITCH + NODE_W;
  const members: Member[] = [
    { ref: 'head', slot: 0 },
    ...state.order.map((node) => ({ ref: String(node.id), slot: node.slot })),
    { ref: 'tail', slot: state.tailSlot },
  ];
  const tone = (name: string): ArrowTone => state.tones[name] ?? 'idle';
  const nodes: LruNode[] = [...state.order, ...(state.out ? [state.out] : [])].sort((a, b) => a.id - b.id);
  const drawn: { ref: string; node?: LruNode }[] = [{ ref: 'head' }, { ref: 'tail' }, ...nodes.map((node) => ({ ref: String(node.id), node }))];
  // Where each node is drawn, for the map's arrows.
  const spot = new Map<number, { slot: number; y: number }>(state.order.map((node) => [node.id, { slot: node.slot, y: LIST_Y }]));
  if (state.out) spot.set(state.out.id, { slot: state.out.slot, y: OUT_Y });

  const label = `LRU cache. Map keys: ${state.entries.map((entry) => entry.key).join(', ') || 'none'}. List from most to least recently used: ${
    state.order.map((node) => `${node.key}: ${node.value}`).join(', ') || 'empty'
  }.`;

  return (
    <Stage caption="Each map entry points straight at its node, so a key is found in one step. The list keeps the order of use: head.next is the newest, tail.prev the oldest.">
      <div className="flex flex-col gap-5">
        <WideBox width={width} min={width * SHRINK} grow={1.3}>
          <svg viewBox={`0 0 ${width} ${HEIGHT}`} className="block w-full" role="img" aria-label={label}>
            <text x={LEFT + NODE_W / 2} y={MAP_Y + ENTRY_H / 2} textAnchor="middle" dominantBaseline="central" fontSize={17} fill="var(--ink-2)">
              map
            </text>

            {/* The map's arrows first, so the boxes sit on top of them. */}
            {state.entries.map((entry, i) => {
              const target = entry.node === undefined ? undefined : spot.get(entry.node);
              if (!target) return null;
              return (
                <Arrow
                  key={`arrow-${entry.key}`}
                  from={[x(i + 1) + KEY_W + (NODE_W - KEY_W) / 2, MAP_Y + ENTRY_H / 2]}
                  to={[x(target.slot) + NODE_W / 2, target.y - 2]}
                  tone={entry.state === 'active' ? 'walked' : entry.state === 'new' ? 'written' : 'idle'}
                />
              );
            })}

            {state.entries.map((entry, i) => (
              <g key={`entry-${entry.key}`} transform={`translate(${x(i + 1)}, ${MAP_Y})`}>
                <SvgBox x={0} y={0} width={KEY_W} height={ENTRY_H} state={entry.state} fontSize={18}>
                  {entry.key}
                </SvgBox>
                <rect
                  x={KEY_W}
                  y={0}
                  width={NODE_W - KEY_W}
                  height={ENTRY_H}
                  rx={3}
                  fill="var(--surface)"
                  stroke="var(--line-strong)"
                  strokeWidth={1.5}
                  strokeDasharray={entry.state === 'removed' ? '4 3' : undefined}
                />
                {entry.node === undefined ? (
                  <line x1={KEY_W + 8} y1={ENTRY_H - 8} x2={NODE_W - 8} y2={8} stroke="var(--muted)" strokeWidth={1.5} />
                ) : (
                  <circle cx={KEY_W + (NODE_W - KEY_W) / 2} cy={ENTRY_H / 2} r={3.5} fill="var(--ink-2)" />
                )}
              </g>
            ))}

            {/*
              The boxes, in a fixed order (sentinels, then nodes by age) so that a
              node keeps its element, and slides, when it moves along the list.
              Each list member draws its pointers to the member beside it.
            */}
            {drawn.map(({ ref, node }) => {
              const i = members.findIndex((member) => member.ref === ref);
              const outside = state.out !== undefined && String(state.out.id) === ref;
              const slot = outside ? state.out!.slot : members[i].slot;
              const next = i >= 0 ? members[i + 1] : undefined;
              const prev = i >= 0 ? members[i - 1] : undefined;
              return (
                <g key={ref} style={place(slot, outside ? OUT_Y : LIST_Y)}>
                  {next && <Arrow from={[NODE_W, NEXT_DY]} to={[(next.slot - slot) * PITCH, NEXT_DY]} tone={tone(`${ref}.next`)} />}
                  {prev && <Arrow from={[0, PREV_DY]} to={[(prev.slot - slot) * PITCH + NODE_W, PREV_DY]} tone={tone(`${ref}.prev`)} />}
                  {/* A node outside the list: its own two pointers, set just before it is linked in after head. */}
                  {outside && state.out!.links && (
                    <>
                      <Arrow from={[12, 0]} to={[x(0) - x(slot) + NODE_W - 12, LIST_Y + NODE_H - OUT_Y + 2]} tone="written" />
                      <Arrow from={[NODE_W - 12, 0]} to={[x(members[1].slot) - x(slot) + 12, LIST_Y + NODE_H - OUT_Y + 2]} tone="written" />
                    </>
                  )}
                  {node ? (
                    <SvgBox x={0} y={0} width={NODE_W} height={NODE_H} state={node.state} dashed={outside} fontSize={17}>
                      {`${node.key}: ${node.value}`}
                    </SvgBox>
                  ) : (
                    <>
                      <SvgBox x={0} y={0} width={NODE_W} height={NODE_H} dashed hollow fontSize={16}>
                        {ref}
                      </SvgBox>
                      <text x={NODE_W / 2} y={-10} textAnchor="middle" fontSize={15} fill="var(--muted)">
                        {ref === 'head' ? 'most recent end' : 'least recent end'}
                      </text>
                    </>
                  )}
                </g>
              );
            })}
          </svg>
        </WideBox>

        <CounterRow>
          <Counter label="Hits" value={state.hits} />
          <Counter label="Misses" value={state.misses} />
          <Counter label="Thrown out" value={state.evictions} />
          <Counter label="Size" value={`${state.order.length} of ${state.capacity}`} />
        </CounterRow>
      </div>
    </Stage>
  );
}

export const lruCache = defineStructure<LruState>({
  id: 'lru-cache',
  name: 'LRU cache',
  aka: 'least recently used cache',
  summary:
    'A small, fast store that throws out whatever was used longest ago when it is full. A hash map finds a key in one step; a linked list keeps the order of use.',
  stats: [
    { label: 'Get', value: 'O(1)' },
    { label: 'Put', value: 'O(1)' },
    { label: 'Throws out', value: 'Least recent' },
    { label: 'Capacity here', value: String(LRU_CAPACITY) },
  ],
  howItWorks: [
    'A cache keeps a few values close at hand, here up to 4. Each value is stored under a key, the way a browser keeps pages under their addresses.',
    'A hash map links each key to its node. It finds the node in one step on average, without a search.',
    'The nodes also sit in a doubly linked list in order of use: the node after head is the most recently used, and the node before tail the least.',
    'Every get or put of a key counts as a use, so its node is taken out of the list and put back in just after head. With prev and next pointers that is a handful of pointer changes, wherever the node was.',
    'When a new key arrives and the cache is full, the node before tail is the one used longest ago. It is unlinked and its key deleted from the map to make room.',
    'head and tail are sentinels: dummy nodes that are never removed. Because every real node always has a node on each side, the code never has to check for null.',
  ],
  pseudocode,
  sources,
  operations: [
    { name: 'get', takesValue: true },
    { name: 'put', takesValue: true, kind: 'pair' },
  ],
  defaultOps: 'put 1 10, put 2 20, put 3 30, get 1, put 4 40, put 5 50, get 2, get 3, put 1 15',
  presets: [
    { label: 'Hits, a miss, a throw-out', ops: 'put 1 10, put 2 20, put 3 30, get 1, put 4 40, put 5 50, get 2, get 3, put 1 15' },
    { label: 'Use keeps a key in', ops: 'put 1 10, put 2 20, put 3 30, put 4 40, get 1, put 5 50, put 6 60, get 1, get 2' },
    { label: 'Change a value', ops: 'put 1 10, put 2 20, put 1 11, get 1, put 2 22, get 2' },
    { label: 'A long scan pushes all out', ops: 'put 1 10, put 2 20, get 1, put 3 30, put 4 40, put 5 50, put 6 60, put 7 70, get 1, get 2' },
  ],
  empty: emptyLru,
  run: (ops) => runLru(ops),
  View: LruView,
});
