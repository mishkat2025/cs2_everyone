// Drawing pieces shared by this pack's pictures: a tree of circles whose
// nodes glide to their new places, a pointer tag drawn in SVG, the box that
// lets a wide drawing scroll instead of shrinking, and a row of array boxes.

import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { cx } from '../../components/ui';

/**
 * What the current step is doing to a node or a box. The same words are used
 * on every page of the pack, and mean the same colour everywhere.
 */
export type Tone = 'idle' | 'waiting' | 'look' | 'path' | 'done' | 'changed' | 'skip' | 'output';

// Written out in full: the fill, outline and text of a circle in each tone.
export const nodeFill: Record<Tone, string> = {
  idle: 'var(--raised)',
  waiting: 'var(--plain)',
  look: 'var(--compare)',
  path: 'var(--raised)',
  done: 'var(--done)',
  changed: 'var(--swap)',
  skip: 'var(--sunken)',
  output: 'var(--cipher)',
};
export const nodeStroke: Record<Tone, string> = {
  idle: 'var(--line-strong)',
  waiting: 'var(--plain)',
  look: 'var(--compare)',
  path: 'var(--compare)',
  done: 'var(--done)',
  changed: 'var(--swap)',
  skip: 'var(--line-strong)',
  output: 'var(--cipher)',
};
export const nodeInk: Record<Tone, string> = {
  idle: 'var(--ink)',
  waiting: 'var(--on-signal)',
  look: 'var(--on-signal)',
  path: 'var(--ink)',
  done: 'var(--on-signal)',
  changed: 'var(--on-signal)',
  skip: 'var(--muted)',
  output: 'var(--on-signal)',
};

/** The classes of an HTML box in each tone, written out in full so Tailwind can see them. */
export const boxTone: Record<Tone, string> = {
  idle: 'border-line-strong bg-raised text-ink',
  waiting: 'border-plain bg-plain-soft text-ink',
  look: 'border-compare bg-compare text-on-signal',
  path: 'border-compare bg-raised text-ink outline-2 -outline-offset-2 outline-compare',
  done: 'border-done bg-done text-on-signal',
  changed: 'border-swap bg-swap text-on-signal',
  skip: 'border-dashed border-line-strong bg-sunken text-muted',
  output: 'border-cipher bg-cipher text-on-signal',
};

export const GLIDE = { duration: 0.35, ease: 'easeInOut' } as const;

/** The tallest a drawing grows to on a wide screen, in pixels. */
const MAX_HEIGHT = 620;

/** A drawing `width` units wide, shown at roughly one pixel per unit: never much smaller (it scrolls instead) or much larger. */
export function WideSvg({
  width,
  height,
  label,
  children,
  grow = 1.6,
}: {
  width: number;
  height: number;
  label: string;
  children: ReactNode;
  /** How far the drawing may grow past one pixel per unit on a wide screen. */
  grow?: number;
}) {
  // A deep, narrow drawing stops growing once it is about MAX_HEIGHT pixels tall,
  // so a tall tree does not push the step note far down the page.
  const maxWidth = Math.min(width * grow, (width * MAX_HEIGHT) / height);
  return (
    <div className="scroll-thin overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto block w-full"
        style={{ minWidth: Math.min(width * 0.8, 1200), maxWidth }}
        role="img"
        aria-label={label}
      >
        {children}
      </svg>
    </div>
  );
}

/** The name of a pointer (cur, i, root ...) in a small accent box. `anchor` says which side of x the box sits on. */
export function SvgTag({ x, y, anchor = 'middle', children }: { x: number; y: number; anchor?: 'start' | 'middle' | 'end'; children: string }) {
  const size = 14;
  const width = children.length * size * 0.62 + 10;
  const height = size + 6;
  const left = anchor === 'start' ? x : anchor === 'end' ? x - width : x - width / 2;
  return (
    <g>
      <rect x={left} y={y - height / 2} width={width} height={height} rx={2} fill="var(--accent)" />
      <text
        x={left + width / 2}
        y={y}
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="var(--font-mono)"
        fontSize={size}
        fontWeight={700}
        fill="var(--on-accent)"
      >
        {children}
      </text>
    </g>
  );
}

export interface CircleNode {
  /** Stays the same while the node exists, so the drawing can move it smoothly. */
  id: string | number;
  /** Column (may be a fraction) and level (0 = top). */
  column: number;
  level: number;
  label: string;
  tone: Tone;
  /** A second ring round the circle, for example "a word ends here" in a trie. */
  ring?: boolean;
  /** Small text under the node. */
  sub?: string;
  /** A pointer name beside the node. */
  tag?: string;
  /** Id of the parent, to draw the edge. */
  parent?: string | number;
  /** The edge up to the parent is lit: part of the walk. */
  edgeLit?: boolean;
}

// Sizes in the drawing's own units.
const COL = 58;
const LEVEL = 86;
const R = 21;
const PAD_X = 40;
const TOP = R + 28;

/** A tree of circles. `columns` and `levels` are the room to keep, so the picture keeps its size while the tree changes. */
export function CircleTree({
  nodes,
  columns,
  levels,
  label,
  emptyText,
}: {
  nodes: CircleNode[];
  columns: number;
  levels: number;
  label: string;
  /** Written in the middle of the drawing when there are no nodes, so the drawing keeps its size. */
  emptyText?: string;
}) {
  const width = 2 * PAD_X + columns * COL;
  const height = TOP + levels * LEVEL + R + 36;
  const x = (node: CircleNode) => PAD_X + (node.column + 0.5) * COL;
  const y = (node: CircleNode) => TOP + node.level * LEVEL;
  const byId = new Map(nodes.map((node) => [node.id, node]));

  return (
    <WideSvg width={width} height={height} label={label}>
      {nodes.length === 0 && emptyText && (
        <text x={width / 2} y={height / 2} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-sans)" fontSize={16} fill="var(--muted)">
          {emptyText}
        </text>
      )}
      {nodes.map((node) => {
        const parent = node.parent === undefined ? undefined : byId.get(node.parent);
        if (!parent) return null;
        return (
          <motion.line
            key={`edge-${node.id}`}
            initial={false}
            animate={{ x1: x(parent), y1: y(parent), x2: x(node), y2: y(node) }}
            transition={GLIDE}
            stroke={node.edgeLit ? 'var(--compare)' : 'var(--line-strong)'}
            strokeWidth={node.edgeLit ? 4 : 2}
            strokeDasharray={node.tone === 'skip' ? '5 5' : undefined}
            style={{ transition: 'stroke 0.2s' }}
          />
        );
      })}
      {nodes.map((node) => (
        <motion.g key={`node-${node.id}`} initial={false} animate={{ x: x(node), y: y(node) }} transition={GLIDE}>
          {node.ring && <circle r={R + 5} fill="none" stroke="var(--done)" strokeWidth={3} />}
          <circle
            r={R}
            fill={nodeFill[node.tone]}
            stroke={nodeStroke[node.tone]}
            strokeWidth={node.tone === 'path' ? 3.5 : 1.5}
            strokeDasharray={node.tone === 'skip' ? '5 4' : undefined}
            style={{ transition: 'fill 0.2s, stroke 0.2s' }}
          />
          <text textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={18} fontWeight={700} fill={nodeInk[node.tone]}>
            {node.label}
          </text>
          {node.sub && (
            <text
              y={R + (node.ring ? 20 : 16)}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="var(--font-mono)"
              fontSize={14}
              fill="var(--ink-2)"
              stroke="var(--sunken)"
              strokeWidth={4}
              strokeLinejoin="round"
              paintOrder="stroke"
            >
              {node.sub}
            </text>
          )}
        </motion.g>
      ))}
      {/* Tags go on top, up and to the right of their node. */}
      {nodes.map((node) =>
        node.tag ? (
          <motion.g key={`tag-${node.id}`} initial={false} animate={{ x: x(node), y: y(node) }} transition={GLIDE}>
            <SvgTag x={R - 2} y={-R - 8} anchor="start">
              {node.tag}
            </SvgTag>
          </motion.g>
        ) : null,
      )}
    </WideSvg>
  );
}

/** A value in a box, coloured by what the step is doing to it. */
export function Box({ children, tone = 'idle', className }: { children: ReactNode; tone?: Tone; className?: string }) {
  return (
    <span
      className={cx(
        'flex h-11 min-w-11 items-center justify-center rounded-lg border px-2 font-mono text-base font-semibold tabular-nums transition-colors duration-200',
        boxTone[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** Writes a number in binary with a fixed number of digits, for example 6 in 4 bits is 0110. */
export const binary = (value: number, bits: number) => value.toString(2).padStart(bits, '0');
