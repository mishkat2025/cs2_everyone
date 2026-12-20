// Shared pieces for drawing a preview (src/previews/kits). Using them keeps the previews looking like one set.
//
// A preview is an SVG 80 units wide and 56 high, shown at exactly that size in pixels: one unit is one pixel.
// So there is room for a handful of shapes and a few characters, not for sentences. Colour carries the
// meaning, with the same colours the full simulations use.

import type { ReactNode } from 'react';

export const WIDTH = 80;
export const HEIGHT = 56;
/** Keep shapes this far from the edge. */
export const PAD = 6;

/** What a shape is doing in this frame. The names match the colours of the full simulations. */
export type Tone =
  | 'idle' // not involved: grey
  | 'look' // being looked at or compared: yellow
  | 'move' // just moved, removed or changed: red-pink
  | 'done' // finished, found or added: green
  | 'plain' // plaintext or an input: blue
  | 'cipher' // ciphertext or an output: orange
  | 'key' // a key or secret: green
  | 'danger' // an attack or a failure: red
  | 'accent' // the site's accent colour
  | 'violet' // a third state where the full simulation uses violet (for example a filtered port)
  | 'faint'; // present but out of play: dim outline only

// Written out in full so Tailwind can see the class names.
export const fill: Record<Tone, string> = {
  idle: 'fill-bar',
  look: 'fill-compare',
  move: 'fill-swap',
  done: 'fill-done',
  plain: 'fill-plain',
  cipher: 'fill-cipher',
  key: 'fill-key',
  danger: 'fill-danger',
  accent: 'fill-accent',
  violet: 'fill-violet',
  faint: 'fill-raised',
};
export const stroke: Record<Tone, string> = {
  idle: 'stroke-line-strong',
  look: 'stroke-compare',
  move: 'stroke-swap',
  done: 'stroke-done',
  plain: 'stroke-plain',
  cipher: 'stroke-cipher',
  key: 'stroke-key',
  danger: 'stroke-danger',
  accent: 'stroke-accent',
  violet: 'stroke-violet',
  faint: 'stroke-line',
};
/** The colour for text drawn on top of a shape of this tone. */
export const inkOn: Record<Tone, string> = {
  idle: 'fill-ink',
  look: 'fill-on-signal',
  move: 'fill-on-signal',
  done: 'fill-on-signal',
  plain: 'fill-on-signal',
  cipher: 'fill-on-signal',
  key: 'fill-on-signal',
  danger: 'fill-on-signal',
  accent: 'fill-on-accent',
  violet: 'fill-on-signal',
  faint: 'fill-muted',
};
/** The colour for text drawn straight on the background. */
export const ink: Record<Tone, string> = {
  idle: 'fill-ink-2',
  look: 'fill-compare',
  move: 'fill-swap',
  done: 'fill-done',
  plain: 'fill-plain',
  cipher: 'fill-cipher',
  key: 'fill-key',
  danger: 'fill-danger',
  accent: 'fill-accent-ink',
  violet: 'fill-violet',
  faint: 'fill-muted',
};

/** The frame every preview is drawn in. */
export function Canvas({ children }: { children: ReactNode }) {
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block h-full w-full font-mono" focusable="false">
      {children}
    </svg>
  );
}

/**
 * A box with an optional character or two inside. Give `slide` the box's place and leave x and y at 0 to have
 * it glide when the place changes (keep the same React key for the same thing).
 */
export function Box({
  x = 0,
  y = 0,
  w,
  h,
  tone = 'idle',
  text,
  size = 8,
  slide,
  opacity = 1,
}: {
  x?: number;
  y?: number;
  w: number;
  h: number;
  tone?: Tone;
  text?: string | number;
  size?: number;
  slide?: { x: number; y: number };
  opacity?: number;
}) {
  return (
    <g className="preview-move" style={{ transform: slide ? `translate(${slide.x}px, ${slide.y}px)` : undefined, opacity }}>
      <rect x={x} y={y} width={w} height={h} rx={1.5} className={`preview-colour ${fill[tone]}`} />
      {text !== undefined && (
        <text x={x + w / 2} y={y + h / 2 + size * 0.36} textAnchor="middle" fontSize={size} fontWeight={700} className={inkOn[tone]}>
          {text}
        </text>
      )}
    </g>
  );
}

/** A round node with an optional character inside, for trees and graphs. The text is 1.25 times the radius unless  says otherwise. */
export function Dot({ x, y, r = 6, tone = 'idle', text, size = r * 1.25, opacity = 1 }: { x: number; y: number; r?: number; tone?: Tone; text?: string | number; size?: number; opacity?: number }) {
  return (
    <g className="preview-fade" style={{ opacity }}>
      <circle cx={x} cy={y} r={r} className={`preview-colour ${fill[tone]}`} />
      {text !== undefined && (
        <text x={x} y={y + size * 0.36} textAnchor="middle" fontSize={size} fontWeight={700} className={inkOn[tone]}>
          {text}
        </text>
      )}
    </g>
  );
}

/** A line between two points, for edges, links and arrows without heads. */
export function Line({ from, to, tone = 'idle', width = 1.2, dashed, opacity = 1 }: { from: [number, number]; to: [number, number]; tone?: Tone; width?: number; dashed?: boolean; opacity?: number }) {
  return (
    <line
      x1={from[0]}
      y1={from[1]}
      x2={to[0]}
      y2={to[1]}
      strokeWidth={width}
      strokeLinecap="round"
      strokeDasharray={dashed ? '2 2' : undefined}
      className={`preview-fade ${stroke[tone]}`}
      style={{ opacity }}
    />
  );
}

/** A few characters straight on the background. Keep it to about eight characters at size 8. */
export function Label({ x, y, text, tone = 'idle', size = 8, anchor = 'middle', opacity = 1 }: { x: number; y: number; text: string | number; tone?: Tone; size?: number; anchor?: 'start' | 'middle' | 'end'; opacity?: number }) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} fontWeight={600} className={`preview-fade ${ink[tone]}`} style={{ opacity }}>
      {text}
    </text>
  );
}

/** The left edge of each of `count` equal slots across the picture, and their width. */
export function slots(count: number, gap = 2, from = PAD, to = WIDTH - PAD) {
  const width = (to - from - gap * (count - 1)) / count;
  return { width, x: (i: number) => from + i * (width + gap) };
}
