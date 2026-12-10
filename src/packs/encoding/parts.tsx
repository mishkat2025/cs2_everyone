// Drawing pieces shared by the pages of this pack: a bit or digit in a box,
// a box the visitor can click to flip a bit, and a row of example buttons.

import type { ReactNode } from 'react';
import { PresetButton, cx } from '../../components/ui';

/** What a box is saying. The colours mean the same thing on every page of the site. */
export type CellTone =
  | 'idle' // untouched
  | 'plain' // input, waiting
  | 'cipher' // output
  | 'key' // a check or parity value
  | 'current' // being looked at right now
  | 'done' // finished, correct
  | 'changed' // just changed, or wrong
  | 'empty' // nothing here yet
  | 'violet'
  | 'cyan';

// Written out in full so Tailwind can see the class names.
const toneClass: Record<CellTone, string> = {
  idle: 'border-line-strong bg-raised text-ink',
  plain: 'border-plain bg-plain-soft text-ink',
  cipher: 'border-cipher bg-cipher-soft text-ink',
  key: 'border-key bg-key-soft text-ink',
  current: 'border-compare bg-compare text-on-signal',
  done: 'border-done bg-done text-on-signal',
  changed: 'border-swap bg-swap text-on-signal',
  empty: 'border-dashed border-line-strong bg-transparent text-muted',
  violet: 'border-violet bg-violet-soft text-ink',
  cyan: 'border-cyan bg-cyan-soft text-ink',
};

const sizeClass = {
  sm: 'h-7 min-w-7 px-1 text-sm',
  md: 'h-9 min-w-9 px-1.5 text-base',
  lg: 'h-11 min-w-11 px-2 text-lg',
};

/** One bit, digit or character in a square box. */
export function Cell({
  children,
  tone = 'idle',
  size = 'md',
  className,
  title,
}: {
  children?: ReactNode;
  tone?: CellTone;
  size?: keyof typeof sizeClass;
  className?: string;
  title?: string;
}) {
  return (
    <span
      title={title}
      className={cx(
        'inline-flex shrink-0 items-center justify-center rounded-md border font-mono font-semibold tabular-nums transition-colors duration-200',
        sizeClass[size],
        toneClass[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}

/**
 * A box the visitor presses to damage one bit or digit on its way to the
 * receiver. Pressed means "this one gets flipped".
 */
export function FlipToggle({
  label,
  pressed,
  onToggle,
  caption,
  children,
}: {
  /** Read by screen readers, for example "Flip bit 3". */
  label: string;
  pressed: boolean;
  onToggle: () => void;
  /** Small text under the box, for example the position number. */
  caption?: string;
  children: ReactNode;
}) {
  return (
    <span className="inline-flex flex-col items-center gap-1">
      <button
        type="button"
        aria-label={label}
        aria-pressed={pressed}
        title={label}
        onClick={onToggle}
        className={cx(
          'inline-flex h-9 min-w-9 items-center justify-center rounded-md border px-1.5 font-mono text-base font-semibold tabular-nums transition-colors duration-200',
          pressed ? toneClass.changed : 'border-line-strong bg-raised text-ink hover:border-muted hover:bg-sunken',
        )}
      >
        {children}
      </button>
      {caption !== undefined && <span className="font-mono text-xs text-muted">{caption}</span>}
    </span>
  );
}

/** A labelled row of one-click examples, placed at the bottom of an input card. */
export function Examples<T extends { label: string }>({
  presets,
  onPick,
  label = 'Try an example',
}: {
  presets: T[];
  onPick: (preset: T) => void;
  label?: string;
}) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <span className="mb-2 block text-sm font-medium text-ink">{label}</span>
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => (
          <PresetButton key={preset.label} onClick={() => onPick(preset)}>
            {preset.label}
          </PresetButton>
        ))}
      </div>
    </div>
  );
}

/** A small word naming a row of a picture, set to the left of or above it. */
export function RowLabel({ children }: { children: ReactNode }) {
  return <span className="block text-sm font-medium text-ink-2">{children}</span>;
}

/** Eight bits of a byte as text, most significant first. */
export const byteBits = (value: number) => value.toString(2).padStart(8, '0');

/** How a box drawn inside an SVG picture looks. The names match CellTone where they can. */
export type SvgLook = 'hidden' | 'none' | 'idle' | 'plain' | 'cipher' | 'key' | 'violet' | 'current' | 'done' | 'changed';

const svgLook: Record<SvgLook, { fill: string; opacity: number; stroke: string; dash?: string; text: string }> = {
  // Not filled in yet.
  hidden: { fill: 'var(--raised)', opacity: 1, stroke: 'var(--line-strong)', text: 'var(--muted)' },
  // Never used: there is nothing to put here.
  none: { fill: 'var(--sunken)', opacity: 0, stroke: 'var(--line-strong)', dash: '4 4', text: 'var(--muted)' },
  idle: { fill: 'var(--raised)', opacity: 1, stroke: 'var(--line-strong)', text: 'var(--ink)' },
  plain: { fill: 'var(--plain)', opacity: 0.24, stroke: 'var(--plain)', text: 'var(--ink)' },
  cipher: { fill: 'var(--cipher)', opacity: 0.24, stroke: 'var(--cipher)', text: 'var(--ink)' },
  key: { fill: 'var(--key)', opacity: 0.24, stroke: 'var(--key)', text: 'var(--ink)' },
  violet: { fill: 'var(--violet)', opacity: 0.24, stroke: 'var(--violet)', text: 'var(--ink)' },
  current: { fill: 'var(--compare)', opacity: 1, stroke: 'var(--compare)', text: 'var(--on-signal)' },
  done: { fill: 'var(--done)', opacity: 1, stroke: 'var(--done)', text: 'var(--on-signal)' },
  changed: { fill: 'var(--swap)', opacity: 1, stroke: 'var(--swap)', text: 'var(--on-signal)' },
};

/** A square-cornered box with centred text, for pictures drawn in SVG. */
export function SvgBox({
  x,
  y,
  w,
  h,
  look,
  text,
  fontSize = 15,
}: {
  x: number;
  y: number;
  w: number;
  h: number;
  look: SvgLook;
  text?: string;
  fontSize?: number;
}) {
  const style = svgLook[look];
  return (
    <g>
      <rect
        x={x}
        y={y}
        width={w}
        height={h}
        rx={3}
        fill={style.fill}
        fillOpacity={style.opacity}
        stroke={style.stroke}
        strokeWidth={1.25}
        strokeDasharray={style.dash}
        style={{ transition: 'fill 0.2s, fill-opacity 0.2s, stroke 0.2s' }}
      />
      {text !== undefined && (
        <text
          x={x + w / 2}
          y={y + h / 2}
          textAnchor="middle"
          dominantBaseline="central"
          fontFamily="var(--font-mono)"
          fontSize={fontSize}
          fontWeight={600}
          fill={style.text}
        >
          {text}
        </text>
      )}
    </g>
  );
}
