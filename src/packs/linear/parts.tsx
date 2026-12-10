// Drawing pieces shared by this pack's pictures: an arrow with a head, a
// pointer tag and a value box, all drawn in SVG, and the box that lets a wide
// picture scroll sideways instead of shrinking until it cannot be read.

import type { ReactNode } from 'react';
import type { CellState } from '../../structures/types';

type Point = readonly [number, number];

/** The fill of a box in each state. Written with the colour tokens only. */
export const boxFill: Record<CellState, string> = {
  idle: 'var(--raised)',
  active: 'var(--compare)',
  new: 'var(--done)',
  found: 'var(--done)',
  removed: 'var(--swap)',
};

/** The colour of text on a box in that state. */
export const boxInk = (state: CellState) => (state === 'idle' ? 'var(--ink)' : 'var(--on-signal)');

/** What a pointer arrow is doing: resting, being followed, just written, or about to go. */
export type ArrowTone = 'idle' | 'walked' | 'written' | 'removed';

const arrowStroke: Record<ArrowTone, string> = {
  idle: 'var(--muted)',
  walked: 'var(--compare)',
  written: 'var(--done)',
  removed: 'var(--swap)',
};

/**
 * A pointer: a line from one point to another with a head at the far end.
 * Give `via` to bend it through a control point, for a pointer that has to
 * jump over a node.
 */
export function Arrow({ from, to, via, tone = 'idle', dashed }: { from: Point; to: Point; via?: Point; tone?: ArrowTone; dashed?: boolean }) {
  const HEAD = 7;
  // The head points along the last stretch of the line.
  const [bx, by] = via ?? from;
  const length = Math.hypot(to[0] - bx, to[1] - by) || 1;
  const ux = (to[0] - bx) / length;
  const uy = (to[1] - by) / length;
  // The line stops at the back of the head, so a thick line does not poke through its tip.
  const ex = to[0] - ux * (HEAD - 1);
  const ey = to[1] - uy * (HEAD - 1);
  const stroke = arrowStroke[tone];
  const path = via ? `M ${from[0]} ${from[1]} Q ${via[0]} ${via[1]} ${ex} ${ey}` : `M ${from[0]} ${from[1]} L ${ex} ${ey}`;
  const head = [
    `${to[0]},${to[1]}`,
    `${to[0] - ux * HEAD - uy * 3.5},${to[1] - uy * HEAD + ux * 3.5}`,
    `${to[0] - ux * HEAD + uy * 3.5},${to[1] - uy * HEAD - ux * 3.5}`,
  ].join(' ');

  return (
    <g>
      <path
        d={path}
        fill="none"
        stroke={stroke}
        strokeWidth={tone === 'idle' ? 1.5 : 2.5}
        strokeDasharray={dashed ? '4 4' : undefined}
        style={{ transition: 'stroke 0.2s' }}
      />
      <polygon points={head} fill={stroke} style={{ transition: 'fill 0.2s' }} />
    </g>
  );
}

/** The name of a pointer (head, tail, cur ...) drawn in SVG, centred on x. */
export function SvgTag({ x, y, size = 12, children }: { x: number; y: number; size?: number; children: string }) {
  const width = children.length * size * 0.62 + 10;
  const height = size + 6;
  return (
    <g>
      <rect x={x - width / 2} y={y - height / 2} width={width} height={height} rx={2} fill="var(--accent)" />
      <text
        x={x}
        y={y}
        textAnchor="middle"
        dominantBaseline="central"
        fontFamily="var(--font-mono)"
        fontSize={size}
        fontWeight={600}
        fill="var(--on-accent)"
      >
        {children}
      </text>
    </g>
  );
}

/** A box holding a value, drawn in SVG. */
export function SvgBox({
  x,
  y,
  width,
  height,
  state = 'idle',
  dashed,
  outlined,
  hollow,
  fontSize = 14,
  children,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  fontSize?: number;
  state?: CellState;
  /** A dashed border: the box is not (or no longer) linked in. */
  dashed?: boolean;
  /** A yellow border on an otherwise plain box: the walk has been here. */
  outlined?: boolean;
  /** No fill: an empty slot. */
  hollow?: boolean;
  children?: ReactNode;
}) {
  return (
    <g opacity={state === 'removed' ? 0.7 : 1}>
      <rect
        x={x}
        y={y}
        width={width}
        height={height}
        rx={3}
        fill={hollow ? 'transparent' : boxFill[state]}
        stroke={outlined && state === 'idle' ? 'var(--compare)' : 'var(--line-strong)'}
        strokeWidth={outlined && state === 'idle' ? 2.5 : 1.5}
        strokeDasharray={dashed || state === 'removed' ? '4 3' : undefined}
        style={{ transition: 'fill 0.2s, stroke 0.2s' }}
      />
      {children !== undefined && (
        <text
          x={x + width / 2}
          y={y + height / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily="var(--font-mono)"
          fontSize={fontSize}
          fontWeight={700}
          fill={boxInk(state)}
        >
          {children}
        </text>
      )}
    </g>
  );
}

/**
 * Holds a picture that has a natural width in pixels. It may grow a little on
 * a wide screen and shrink a little on a narrow one, but never below `min`
 * (the width at which its smallest text is still easy to read): below that it
 * scrolls sideways inside its own box instead. Beside the code, the picture
 * column is only about 500 to 600 pixels wide on a laptop, so `min` should be
 * well under that.
 */
export function WideBox({ width, min = width, grow = 1.4, children }: { width: number; min?: number; grow?: number; children: ReactNode }) {
  return (
    <div className="scroll-thin overflow-x-auto pb-1">
      <div className="mx-auto" style={{ minWidth: Math.round(min), maxWidth: width * grow }}>
        {children}
      </div>
    </div>
  );
}
