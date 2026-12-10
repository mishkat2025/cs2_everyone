// Heap sort keeps its heap inside the array: the children of position i are at
// 2i + 1 and 2i + 2. This draws the same array as the tree it stands for, so
// "sift down" can be seen as a value moving down a branch.

import type { ArrayStep } from './types';
import { barState, type BarState } from './ArrayBars';

// Sizes in the drawing's own units. The picture is then scaled to fit its box.
const RADIUS = 20;
const LEVEL_HEIGHT = 72;
/** The least distance between the centres of two nodes side by side. */
const SPACING = 48;
const MIN_WIDTH = 384;
/** Room round the edge, so a node at the side is not cut off. */
const PAD = RADIUS + 4;
/** The picture is never drawn smaller or larger than this many times its own size. */
const MIN_SCALE = 0.8;
const MAX_SCALE = 1.5;

const fill: Record<BarState, string> = {
  found: 'var(--done)',
  moved: 'var(--swap)',
  compare: 'var(--compare)',
  sorted: 'var(--done)',
  idle: 'var(--raised)',
};

/** How many positions at the front still form the heap. The rest are sorted and have left the tree. */
function heapSize(step: ArrayStep) {
  const n = step.array.length;
  if (step.range) return step.range[1] + 1;
  return step.sorted.length === n ? 0 : n;
}

export function HeapTree({ step }: { step: ArrayStep }) {
  const n = step.array.length;
  if (n === 0) return null;
  const size = heapSize(step);
  const depth = Math.floor(Math.log2(n));

  // The widest level decides the width. A bottom level with one node in it needs no room of its own.
  const onBottomLevel = n - (2 ** depth - 1);
  const widestLevel = onBottomLevel > 1 ? depth : Math.max(0, depth - 1);
  const inner = Math.max(MIN_WIDTH, 2 ** widestLevel * SPACING);
  const width = inner + 2 * PAD;
  const height = 2 * PAD + depth * LEVEL_HEIGHT + 18;

  /** Where position i sits in the drawing. */
  const place = (i: number) => {
    const level = Math.floor(Math.log2(i + 1));
    const across = i - (2 ** level - 1);
    return { x: PAD + ((across + 0.5) * inner) / 2 ** level, y: PAD + level * LEVEL_HEIGHT };
  };

  return (
    <div className="stage-grid min-w-0 rounded-xl border border-line px-3 py-5">
      <div className="scroll-thin overflow-x-auto">
        <svg
          viewBox={`0 0 ${width} ${height}`}
          className="mx-auto block w-full"
          style={{ minWidth: width * MIN_SCALE, maxWidth: width * MAX_SCALE }}
          role="img"
          aria-label="The array drawn as a binary tree"
        >
          {step.array.map((_, i) => {
            if (i === 0) return null;
            const parent = Math.floor((i - 1) / 2);
            const from = place(parent);
            const to = place(i);
            const inHeap = i < size;
            return (
              <line
                key={`edge-${i}`}
                x1={from.x}
                y1={from.y}
                x2={to.x}
                y2={to.y}
                stroke="var(--line-strong)"
                strokeWidth={2}
                strokeDasharray={inHeap ? undefined : '4 4'}
                opacity={inHeap ? 1 : 0.5}
              />
            );
          })}
          {step.array.map((value, i) => {
            const { x, y } = place(i);
            const state = barState(step, i);
            const inHeap = i < size;
            const strong = state !== 'idle';
            return (
              <g key={`node-${i}`} opacity={inHeap || state === 'sorted' ? 1 : 0.4}>
                <circle
                  cx={x}
                  cy={y}
                  r={RADIUS}
                  fill={fill[state]}
                  stroke={inHeap ? 'var(--line-strong)' : 'var(--muted)'}
                  strokeDasharray={inHeap ? undefined : '3 3'}
                  strokeWidth={2}
                  style={{ transition: 'fill 0.2s' }}
                />
                <text
                  x={x}
                  y={y}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontFamily="var(--font-mono)"
                  fontSize={17}
                  fontWeight={700}
                  fill={strong ? 'var(--on-signal)' : 'var(--ink)'}
                >
                  {value}
                </text>
                {/* The position in the array. The outline keeps a branch from running through the number. */}
                <text
                  x={x}
                  y={y + RADIUS + 16}
                  textAnchor="middle"
                  fontFamily="var(--font-mono)"
                  fontSize={15}
                  fill="var(--muted)"
                  stroke="var(--sunken)"
                  strokeWidth={4}
                  strokeLinejoin="round"
                  paintOrder="stroke"
                >
                  {i}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="m-0 mt-4 text-center text-sm text-muted">
        The same array as a tree. The small number under a node is its position in the array. Dashed nodes have left the heap
        and are in their final place.
      </p>
    </div>
  );
}
