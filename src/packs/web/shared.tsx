// Drawing pieces shared by the pages of this pack: a tree of labelled boxes
// (the WHERE condition of a query, the elements of a web page) and a card
// that puts the vulnerable code beside the fixed code.

import type { ReactNode } from 'react';
import { motion } from 'motion/react';
import { Card, cx } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import type { Sources } from '../../dsa/code';

/** The fills and outlines a box can have. Each name is one of the site's colour tokens. */
export type Fill = 'raised' | 'sunken' | 'bar' | 'plain' | 'danger' | 'done' | 'compare' | 'violet' | 'cyan';
export type Stroke = 'line' | 'danger' | 'done' | 'plain';

const FILL: Record<Fill, string> = {
  raised: 'var(--raised)',
  sunken: 'var(--sunken)',
  bar: 'var(--bar)',
  plain: 'var(--plain)',
  danger: 'var(--danger)',
  done: 'var(--done)',
  compare: 'var(--compare)',
  violet: 'var(--violet)',
  cyan: 'var(--cyan)',
};
const STROKE: Record<Stroke, string> = {
  line: 'var(--line-strong)',
  danger: 'var(--danger)',
  done: 'var(--done)',
  plain: 'var(--plain)',
};
/** Text on a neutral fill is ink. Text on a signal fill uses the colour made for that. */
const textOn = (fill: Fill) => (fill === 'raised' || fill === 'sunken' || fill === 'bar' ? 'var(--ink)' : 'var(--on-signal)');

export interface DiagramNode {
  id: string;
  label: string;
  /** A second, smaller line inside the box, for example the value a column has in this row. */
  sub?: string;
  /** A word pinned to the corner of the box: true, false, runs, blocked ... */
  flag?: { text: string; fill: Fill };
  fill?: Fill;
  stroke?: Stroke;
  dashed?: boolean;
  /** Draws the yellow outline that means "this is the current step". */
  current?: boolean;
  /** Keeps the node's place in the layout without drawing it yet. */
  hidden?: boolean;
  children: DiagramNode[];
}

const FONT = 14;
const SMALL = 13;
const CHAR = FONT * 0.62;
const GAP = 16;
const PAD = 22;

interface Placed {
  node: DiagramNode;
  x: number;
  y: number;
  width: number;
  parent?: Placed;
}

const boxWidth = (node: DiagramNode) =>
  Math.max(54, Math.max(node.label.length * CHAR, (node.sub?.length ?? 0) * SMALL * 0.62) + 24);

/** Cuts a long label short so its box stays a sensible size. */
export const clip = (text: string, max = 18) => (text.length > max ? `${text.slice(0, max - 1)}…` : text);

/**
 * Draws a tree top-down. Leaves are set side by side and every parent sits
 * above the middle of its children. Hidden nodes keep their place, so a tree
 * that grows step by step never jumps about.
 */
export function TreeDiagram({ root, label }: { root: DiagramNode; label: string }) {
  const hasSub = (node: DiagramNode): boolean => node.sub !== undefined || node.children.some(hasSub);
  const boxHeight = hasSub(root) ? 52 : 36;
  const levelHeight = boxHeight + 34;

  const widths = new Map<DiagramNode, number>();
  const measure = (node: DiagramNode): number => {
    const kids = node.children.reduce((total, child) => total + measure(child), 0) + GAP * Math.max(0, node.children.length - 1);
    const width = Math.max(boxWidth(node), kids);
    widths.set(node, width);
    return width;
  };
  const treeWidth = measure(root);
  // The drawing is exactly as wide as the tree, so a small tree never forces a narrow column to scroll.
  const width = treeWidth + PAD * 2;

  const placed: Placed[] = [];
  let depth = 0;
  const place = (node: DiagramNode, left: number, level: number, parent?: Placed) => {
    const span = widths.get(node)!;
    const me: Placed = { node, x: left + span / 2, y: PAD + level * levelHeight, width: boxWidth(node), parent };
    placed.push(me);
    depth = Math.max(depth, level);
    const kids = node.children.reduce((total, child) => total + widths.get(child)!, 0) + GAP * Math.max(0, node.children.length - 1);
    let at = left + (span - kids) / 2;
    for (const child of node.children) {
      place(child, at, level + 1, me);
      at += widths.get(child)! + GAP;
    }
  };
  place(root, PAD, 0);
  const height = PAD * 2 + depth * levelHeight + boxHeight;
  const shown = placed.filter((item) => !item.node.hidden);

  return (
    <div className="scroll-thin overflow-x-auto">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        className="mx-auto block w-full"
        // Never drawn so small that the labels cannot be read, nor blown up to fill a very wide card.
        style={{ minWidth: Math.round(width * 0.93), maxWidth: Math.round(width * 1.45) }}
        role="img"
        aria-label={label}
      >
        {shown.map(
          ({ node, x, y, parent }) =>
            parent && (
              <line
                key={`edge-${node.id}`}
                x1={parent.x}
                y1={parent.y + boxHeight}
                x2={x}
                y2={y}
                stroke="var(--line-strong)"
                strokeWidth={1.5}
              />
            ),
        )}
        {shown.map(({ node, x, y, width: w }) => {
          const fill = node.fill ?? 'raised';
          const stroke = node.stroke ?? 'line';
          const flagWidth = node.flag ? node.flag.text.length * SMALL * 0.62 + 12 : 0;
          return (
            <motion.g key={node.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.25 }}>
              {node.current && (
                <rect x={x - w / 2 - 5} y={y - 5} width={w + 10} height={boxHeight + 10} rx={6} fill="none" stroke="var(--compare)" strokeWidth={3} />
              )}
              <rect
                x={x - w / 2}
                y={y}
                width={w}
                height={boxHeight}
                rx={4}
                fill={FILL[fill]}
                stroke={STROKE[stroke]}
                strokeWidth={stroke === 'line' ? 1.5 : 3}
                strokeDasharray={node.dashed ? '5 4' : undefined}
                style={{ transition: 'fill 0.2s, stroke 0.2s' }}
              />
              <text
                x={x}
                y={y + (node.sub === undefined ? boxHeight / 2 : 18)}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontSize={FONT}
                fontWeight={700}
                fill={textOn(fill)}
                style={{ whiteSpace: 'pre' }}
              >
                {node.label}
              </text>
              {node.sub !== undefined && (
                <text
                  x={x}
                  y={y + 37}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontFamily="var(--font-mono)"
                  fontSize={SMALL}
                  fill={textOn(fill)}
                  style={{ whiteSpace: 'pre' }}
                >
                  {node.sub}
                </text>
              )}
              {node.flag && (
                <g>
                  <rect
                    x={x + w / 2 - flagWidth + 8}
                    y={y - 11}
                    width={flagWidth}
                    height={20}
                    rx={3}
                    fill={FILL[node.flag.fill]}
                    stroke="var(--line-strong)"
                    strokeWidth={1}
                  />
                  <text
                    x={x + w / 2 - flagWidth / 2 + 8}
                    y={y - 1}
                    textAnchor="middle"
                    dominantBaseline="central"
                    fontFamily="var(--font-mono)"
                    fontSize={SMALL}
                    fontWeight={700}
                    fill={textOn(node.flag.fill)}
                  >
                    {node.flag.text}
                  </text>
                </g>
              )}
            </motion.g>
          );
        })}
      </svg>
    </div>
  );
}

/** One version of a program, with a heading that says which one it is. */
export interface CodeVersion {
  title: string;
  /** One sentence: what this version does with the input. */
  note: string;
  sources: Sources;
  /** Marks the unsafe version with the danger colour and the safe one with green. */
  safe: boolean;
}

/** The unsafe program and the fixed one side by side, each in four languages. */
export function CodeCompare({ title, subtitle, versions }: { title: string; subtitle: string; versions: CodeVersion[] }) {
  return (
    <Card title={title} subtitle={subtitle}>
      <div className="grid gap-5 xl:grid-cols-2">
        {versions.map((version) => (
          <div key={version.title} className="flex min-w-0 flex-col gap-2">
            <h3 className="m-0 flex items-center gap-2 text-base font-semibold text-ink">
              <span aria-hidden="true" className={cx('h-3 w-3 rounded-sm', version.safe ? 'bg-done' : 'bg-danger')} />
              {version.title}
            </h3>
            <p className="m-0 max-w-[72ch] text-sm leading-relaxed text-ink-2">{version.note}</p>
            <CodePanel sources={version.sources} line={-1} />
          </div>
        ))}
      </div>
    </Card>
  );
}

/**
 * Holds the room its contents will need from the very first step, and shows a
 * placeholder there until they appear, so nothing below jumps while playing.
 */
export function Reserved({ show, placeholder, children }: { show: boolean; placeholder: ReactNode; children: ReactNode }) {
  return (
    <div className="relative min-w-0">
      <div className={show ? undefined : 'invisible'} aria-hidden={show ? undefined : true}>
        {children}
      </div>
      {!show && <div className="absolute inset-0">{placeholder}</div>}
    </div>
  );
}

/** A switch between the unsafe way and a defence, with its label above it. */
export function SwitchField({ label, help, children }: { label: string; help?: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
      {help && <span className="mt-1.5 block max-w-[44ch] text-sm text-muted">{help}</span>}
    </div>
  );
}
