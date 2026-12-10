// Pieces shared by the pages of this pack: the row of example buttons and
// the small drawing helpers the SVG pictures are built from.

import { useEffect, useRef, type ReactNode } from 'react';
import { cx } from '../../components/ui';

/** The examples under an input card, each one a PresetButton. */
export function Examples({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="m-0 mb-2 text-sm font-medium text-ink-2">Examples</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** A label above a control that is not a text box, for example a Segmented. */
export function ControlLabel({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      {children}
    </div>
  );
}

/**
 * The box a wide picture sits in: the squared board, scrolling sideways when
 * the picture is wider than the room it has. `follow` (0 at the left edge of
 * the picture, 1 at the right) is the part the current step works on: when
 * the board has to scroll, it scrolls there after each step, so the part
 * being played is never out of sight.
 */
export function Board({ children, className, follow }: { children: ReactNode; className?: string; follow?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = ref.current;
    if (!box || follow === undefined || box.scrollWidth <= box.clientWidth + 1) return;
    const target = Math.max(0, Math.min(follow * box.scrollWidth - box.clientWidth / 2, box.scrollWidth - box.clientWidth));
    if (Math.abs(target - box.scrollLeft) < 8) return;
    const still = typeof window.matchMedia === 'function' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    box.scrollTo({ left: target, behavior: still ? 'auto' : 'smooth' });
  }, [follow]);
  return (
    <div ref={ref} className={cx('stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line p-3 sm:p-4', className)}>
      {children}
    </div>
  );
}

/* ---------- SVG helpers ---------- */

/** What a box in a picture is saying. The same words are used by every picture of the pack. */
export type Look =
  | 'hidden' // not worked out yet
  | 'now' // made or looked at in this step
  | 'plain' // input, plaintext
  | 'cipher' // output, ciphertext
  | 'key' // key material
  | 'mid' // a value in between
  | 'changed' // just changed, or wrong
  | 'done' // finished, correct
  | 'violet'
  | 'cyan';

const lookFill: Record<Look, { fill: string; opacity: number; stroke: string; text: string; dash?: string }> = {
  hidden: { fill: 'var(--sunken)', opacity: 0, stroke: 'var(--line-strong)', text: 'var(--muted)', dash: '3 3' },
  now: { fill: 'var(--compare)', opacity: 1, stroke: 'var(--compare)', text: 'var(--on-signal)' },
  plain: { fill: 'var(--plain)', opacity: 0.24, stroke: 'var(--plain)', text: 'var(--ink)' },
  cipher: { fill: 'var(--cipher)', opacity: 0.24, stroke: 'var(--cipher)', text: 'var(--ink)' },
  key: { fill: 'var(--key)', opacity: 0.24, stroke: 'var(--key)', text: 'var(--ink)' },
  mid: { fill: 'var(--bar)', opacity: 0.45, stroke: 'var(--line-strong)', text: 'var(--ink)' },
  changed: { fill: 'var(--swap)', opacity: 1, stroke: 'var(--swap)', text: 'var(--on-signal)' },
  done: { fill: 'var(--done)', opacity: 1, stroke: 'var(--done)', text: 'var(--on-signal)' },
  violet: { fill: 'var(--violet)', opacity: 0.26, stroke: 'var(--violet)', text: 'var(--ink)' },
  cyan: { fill: 'var(--cyan)', opacity: 0.26, stroke: 'var(--cyan)', text: 'var(--ink)' },
};

const EASE = { transition: 'fill 0.2s, fill-opacity 0.2s, stroke 0.2s' };

/** One square of a picture with a character or two in it. */
export function SvgCell({
  x,
  y,
  w,
  h,
  look,
  ring,
  size = 14,
  children,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  look: Look;
  /** A yellow outline: this box is being read by the current step. */
  ring?: boolean;
  /** Font size of the text inside. */
  size?: number;
  children?: ReactNode;
}) {
  const style = lookFill[look];
  return (
    <g>
      <rect
        x={x + 0.5}
        y={y + 0.5}
        width={w - 1}
        height={h - 1}
        rx={2}
        fill={style.fill}
        fillOpacity={style.opacity}
        stroke={ring ? 'var(--compare)' : style.stroke}
        strokeWidth={ring ? 2 : 1}
        strokeDasharray={ring ? undefined : style.dash}
        style={EASE}
      />
      {look !== 'hidden' && (
        <text
          x={x + w / 2}
          y={y + h / 2 + size * 0.36}
          textAnchor="middle"
          fontFamily="var(--font-mono)"
          fontSize={size}
          fontWeight={600}
          fill={style.text}
        >
          {children}
        </text>
      )}
    </g>
  );
}

/** A small piece of text in a picture: the name of a row or of a part. */
export function SvgLabel({
  x,
  y,
  anchor = 'start',
  strong,
  mono,
  size = 13,
  children,
}: {
  x: number;
  y: number;
  anchor?: 'start' | 'middle' | 'end';
  strong?: boolean;
  mono?: boolean;
  size?: number;
  children: ReactNode;
}) {
  return (
    <text
      x={x}
      y={y}
      textAnchor={anchor}
      fontFamily={mono ? 'var(--font-mono)' : 'var(--font-sans)'}
      fontSize={size}
      fontWeight={strong ? 700 : 500}
      fill={strong ? 'var(--ink)' : 'var(--muted)'}
    >
      {children}
    </text>
  );
}

/** How far along an operation is. */
export type Phase = 'waiting' | 'active' | 'done';

/** The box of an operation (a permutation, the cipher, an S-box), centred on (cx, cy). */
export function OpBox({ cx, cy, w, h = 22, phase, children }: { cx: number; cy: number; w: number; h?: number; phase: Phase; children: ReactNode }) {
  return (
    <g>
      <rect
        x={cx - w / 2}
        y={cy - h / 2}
        width={w}
        height={h}
        rx={3}
        fill={phase === 'active' ? 'var(--compare)' : 'var(--raised)'}
        stroke={phase === 'active' ? 'var(--compare)' : 'var(--line-strong)'}
        strokeWidth={1}
        style={EASE}
      />
      <text
        x={cx}
        y={cy + 4.5}
        textAnchor="middle"
        fontFamily="var(--font-mono)"
        fontSize={13}
        fontWeight={700}
        fill={phase === 'active' ? 'var(--on-signal)' : phase === 'done' ? 'var(--ink)' : 'var(--muted)'}
      >
        {children}
      </text>
    </g>
  );
}

/** The XOR sign: a circle with a cross, centred on (cx, cy). */
export function XorNode({ cx, cy, phase, r = 10 }: { cx: number; cy: number; phase: Phase; r?: number }) {
  const ink = phase === 'active' ? 'var(--on-signal)' : phase === 'done' ? 'var(--ink)' : 'var(--muted)';
  return (
    <g>
      <circle
        cx={cx}
        cy={cy}
        r={r}
        fill={phase === 'active' ? 'var(--compare)' : 'var(--raised)'}
        stroke={phase === 'active' ? 'var(--compare)' : 'var(--line-strong)'}
        style={EASE}
      />
      <line x1={cx - r + 4} y1={cy} x2={cx + r - 4} y2={cy} stroke={ink} strokeWidth={1.5} />
      <line x1={cx} y1={cy - r + 4} x2={cx} y2={cy + r - 4} stroke={ink} strokeWidth={1.5} />
    </g>
  );
}

/** A wire through the given points, drawn with straight pieces. */
export function Wire({ points, lit, dashed }: { points: [number, number][]; lit?: boolean; dashed?: boolean }) {
  return (
    <polyline
      points={points.map(([x, y]) => `${x},${y}`).join(' ')}
      fill="none"
      stroke={lit ? 'var(--compare)' : 'var(--line-strong)'}
      strokeWidth={lit ? 2 : 1.5}
      strokeDasharray={dashed ? '4 4' : undefined}
      style={{ transition: 'stroke 0.2s' }}
    />
  );
}

/** A small arrowhead whose tip is at (x, y), pointing the given way. */
export function ArrowHead({ x, y, direction, lit }: { x: number; y: number; direction: 'down' | 'up' | 'left' | 'right'; lit?: boolean }) {
  const s = 4.5;
  const shape = {
    down: `${x},${y} ${x - s},${y - s * 1.6} ${x + s},${y - s * 1.6}`,
    up: `${x},${y} ${x - s},${y + s * 1.6} ${x + s},${y + s * 1.6}`,
    left: `${x},${y} ${x + s * 1.6},${y - s} ${x + s * 1.6},${y + s}`,
    right: `${x},${y} ${x - s * 1.6},${y - s} ${x - s * 1.6},${y + s}`,
  }[direction];
  return <polygon points={shape} fill={lit ? 'var(--compare)' : 'var(--line-strong)'} style={{ transition: 'fill 0.2s' }} />;
}
