// The doubly linked list page: nodes drawn with a prev cell, a value and a
// next cell, and every pointer as an arrow. The steps come from logic/dll.ts.

import { Stage } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { pseudocode, sources } from './code/dll';
import { MAX_NODES, emptyList, runDll, type DllNode, type DllState } from './logic/dll';
import { Arrow, SvgBox, SvgTag, WideBox } from './parts';

// Sizes in the picture's own units (they are pixels when it is not stretched).
const NODE_W = 88;
const NODE_H = 44;
const CELL = 22; // the width of a pointer cell at either end of a node
const PITCH = 120; // from one node's left edge to the next node's
const LEFT = 20;
const TOP = 58;
const HEIGHT = 156;
/** The picture always has room for at least this many nodes, so the empty list is not drawn tiny. */
const MIN_COLUMNS = 4;
/**
 * How far the picture may shrink before it scrolls instead: the values are
 * still about 12 pixels then, and seven nodes fit beside the code on a laptop.
 */
const SHRINK = 0.68;
/** The width of the picture with room for `count` nodes. */
const widthFor = (count: number) => LEFT * 2 + count * PITCH - (PITCH - NODE_W);
// The two pointers between neighbours run at different heights so they do not sit on top of each other.
const NEXT_Y = 14;
const PREV_Y = 30;

/** A pointer cell: a dot when it points somewhere, a slash when it is null. */
function PointerCell({ x, y, isNull, dashed }: { x: number; y: number; isNull: boolean; dashed: boolean }) {
  return (
    <g>
      <rect
        x={x}
        y={0}
        width={CELL}
        height={NODE_H}
        rx={3}
        fill="var(--surface)"
        stroke="var(--line-strong)"
        strokeWidth={1.5}
        strokeDasharray={dashed ? '4 3' : undefined}
      />
      {isNull ? (
        <line x1={x + 5} y1={NODE_H - 6} x2={x + CELL - 5} y2={6} stroke="var(--muted)" strokeWidth={1.5} />
      ) : (
        <circle cx={x + CELL / 2} cy={y} r={3} fill="var(--ink-2)" />
      )}
    </g>
  );
}

/** Where a node is drawn. Moving it with a CSS transform lets it slide when the list changes. */
const place = (index: number) => ({
  transform: `translate(${LEFT + index * PITCH}px, ${TOP}px)`,
  transition: 'transform 0.25s',
});

/** One of a node's two pointers, drawn from its dot to the node it points at. `gap` is how many places away that is. */
function PointerArrow({ node, field, gap }: { node: DllNode; field: 'next' | 'prev'; gap: number }) {
  const tone = field === 'next' ? node.nextTone : node.prevTone;
  const dashed = tone === 'removed';
  if (field === 'next') {
    const from = [NODE_W - CELL / 2, NEXT_Y] as const;
    // A neighbour is reached straight across. Anything further is reached by a curve over the top.
    return gap === 1 ? (
      <Arrow from={from} to={[PITCH, NEXT_Y]} tone={tone} dashed={dashed} />
    ) : (
      <Arrow from={from} to={[gap * PITCH + CELL / 2, 0]} via={[(gap * PITCH + NODE_W) / 2, -72]} tone={tone} dashed={dashed} />
    );
  }
  const from = [CELL / 2, PREV_Y] as const;
  return gap === -1 ? (
    <Arrow from={from} to={[NODE_W - PITCH, PREV_Y]} tone={tone} dashed={dashed} />
  ) : (
    <Arrow from={from} to={[gap * PITCH + NODE_W - CELL / 2, NODE_H]} via={[(gap * PITCH + NODE_W) / 2, NODE_H + 72]} tone={tone} dashed={dashed} />
  );
}

function DllView({ state }: { state: DllState }) {
  const index = new Map(state.nodes.map((node, i) => [node.id, i]));
  const values = state.nodes.filter((node) => !node.loose).map((node) => node.value);
  const label = values.length === 0 ? 'Doubly linked list: empty' : `Doubly linked list, head to tail: ${values.join(', ')}`;
  const width = widthFor(Math.min(MAX_NODES, Math.max(MIN_COLUMNS, state.columns, state.nodes.length)));

  return (
    <Stage caption="Each node has three cells: prev, the value, and next. A dot is a pointer, and a slash means null.">
      <WideBox width={width} min={width * SHRINK}>
        <svg viewBox={`0 0 ${width} ${HEIGHT}`} className="block w-full" role="img" aria-label={label}>
          {state.nodes.length === 0 && (
            <text x={width / 2} y={TOP + NODE_H / 2} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={17} fill="var(--muted)">
              head = null, tail = null
            </text>
          )}

          {/* The boxes first, so that no arrow ends up hidden behind one. */}
          {state.nodes.map((node, i) => (
            <g key={node.id} style={place(i)}>
              <PointerCell x={0} y={PREV_Y} isNull={node.prev === null} dashed={node.loose} />
              <PointerCell x={NODE_W - CELL} y={NEXT_Y} isNull={node.next === null} dashed={node.loose} />
              <SvgBox x={CELL} y={0} width={NODE_W - 2 * CELL} height={NODE_H} state={node.state} dashed={node.loose} fontSize={18}>
                {node.value}
              </SvgBox>
            </g>
          ))}

          {state.nodes.map((node, i) => (
            <g key={node.id} style={place(i)}>
              {node.next !== null && <PointerArrow node={node} field="next" gap={index.get(node.next)! - i} />}
              {node.prev !== null && <PointerArrow node={node} field="prev" gap={index.get(node.prev)! - i} />}
              {/* head and tail sit side by side, so a one-node list shows both without them overlapping. */}
              {node.id === state.head && (
                <SvgTag x={CELL - 1} y={-16} size={14}>
                  head
                </SvgTag>
              )}
              {node.id === state.tail && (
                <SvgTag x={NODE_W - CELL + 1} y={-16} size={14}>
                  tail
                </SvgTag>
              )}
              {node.id === state.cur && (
                <SvgTag x={NODE_W / 2} y={NODE_H + 16} size={14}>
                  cur
                </SvgTag>
              )}
            </g>
          ))}
        </svg>
      </WideBox>
    </Stage>
  );
}

export const doublyLinkedList = defineStructure<DllState>({
  id: 'doubly-linked-list',
  name: 'Doubly linked list',
  summary:
    'A chain of nodes where each one points at the node after it and the node before it. Both ends can be reached at once, and a node in hand can be removed without a walk.',
  stats: [
    { label: 'Add at either end', value: 'O(1)' },
    { label: 'Remove at either end', value: 'O(1)' },
    { label: 'Remove a node in hand', value: 'O(1)' },
    { label: 'Search', value: 'O(n)' },
    { label: 'Pointers per node', value: '2' },
  ],
  howItWorks: [
    'Every node holds a value and two pointers: "next" names the node after it and "prev" the node before it. A pointer that names nothing is null.',
    'The list keeps two pointers of its own: "head" names the first node and "tail" the last, so both ends are one step away.',
    'Adding at an end changes three pointers: the new node\'s pointer to the old end, the old end\'s pointer back to it, and head or tail. Into an empty list, head and tail both move to the new node. No other node is visited.',
    'To take a node out, the node before it is made to point at the node after it, and the node after it is made to point back. That is two pointer changes, wherever the node is.',
    'A singly linked list cannot do that: from a node it cannot reach the node before it, so removing means walking from the head. The prev pointer is what buys the speed, at the cost of one more pointer per node.',
    'Search still walks node by node from the head, because there is no index to jump to.',
  ],
  pseudocode,
  sources,
  operations: [
    { name: 'addFirst', takesValue: true },
    { name: 'addLast', takesValue: true },
    { name: 'removeFirst', takesValue: false },
    { name: 'removeLast', takesValue: false },
    { name: 'remove', takesValue: true },
    { name: 'search', takesValue: true },
  ],
  defaultOps: 'addLast 12, addLast 8, addFirst 5, addLast 3, search 8, remove 8, removeFirst, removeLast',
  presets: [
    { label: 'Build, search, remove', ops: 'addLast 12, addLast 8, addFirst 5, addLast 3, search 8, remove 8, removeFirst, removeLast' },
    { label: 'Remove from the middle', ops: 'addLast 1, addLast 2, addLast 3, addLast 4, addLast 5, remove 3, remove 4' },
    { label: 'Empty it from both ends', ops: 'addLast 1, addLast 2, addLast 3, removeFirst, removeLast, removeFirst, removeFirst' },
    { label: 'Value not there', ops: 'addFirst 4, addFirst 9, addFirst 6, search 7, remove 7' },
  ],
  empty: emptyList,
  run: runDll,
  View: DllView,
});
