// Small drawing pieces the greedy and geometry pages share: the board a
// picture sits on, the row of example buttons, a value in a square box, and
// a pointer-style tag for inside an SVG.

import type { ReactNode } from 'react';
import { PresetButton, cx } from '../../components/ui';

/** The squared board a picture is drawn on. Wide pictures scroll inside it on a narrow screen. */
export function Board({ children, caption }: { children: ReactNode; caption?: ReactNode }) {
  return (
    <div className="stage-grid min-w-0 rounded-xl border border-line">
      <div className="scroll-thin overflow-x-auto px-3 py-4 sm:px-4 sm:py-5">{children}</div>
      {caption && <p className="m-0 max-w-[72ch] px-4 pb-4 text-sm text-muted">{caption}</p>}
    </div>
  );
}

/** The "Try an example" buttons of an input card. */
export function PresetRow<T extends { label: string }>({ presets, onPick, title = 'Try an example' }: { presets: T[]; onPick: (preset: T) => void; title?: string }) {
  return (
    <div className="min-w-0 basis-full">
      <span className="mb-1.5 block text-sm font-medium text-ink">{title}</span>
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

export type BoxTone = 'empty' | 'idle' | 'wait' | 'current' | 'done' | 'danger' | 'out';

// Written out in full so Tailwind can see the class names.
const boxClass: Record<BoxTone, string> = {
  empty: 'border-dashed border-line-strong text-muted',
  idle: 'border-line-strong bg-raised text-ink',
  wait: 'border-plain bg-plain-soft text-ink',
  current: 'border-compare bg-compare text-on-signal',
  done: 'border-done bg-done text-on-signal',
  danger: 'border-danger border-dashed bg-danger-soft text-ink-2',
  out: 'border-cipher bg-cipher text-on-signal',
};

/** One value in a square box, coloured by what it is in this step. */
export function Box({
  children,
  tone = 'idle',
  sub,
  wide,
  label,
}: {
  children?: ReactNode;
  tone?: BoxTone;
  sub?: ReactNode;
  wide?: boolean;
  /** Text read by screen readers when the box's meaning is carried by its colour. */
  label?: string;
}) {
  return (
    <span className="flex flex-col items-center gap-1" aria-label={label}>
      <span
        className={cx(
          'flex h-11 items-center justify-center rounded-md border px-1.5 font-mono text-lg font-semibold tabular-nums transition-colors duration-200',
          wide ? 'min-w-14' : 'min-w-11',
          boxClass[tone],
        )}
      >
        {children}
      </span>
      {sub !== undefined && <span className="font-mono text-xs whitespace-nowrap text-muted">{sub}</span>}
    </span>
  );
}

/** A small label in the accent colour, drawn inside an SVG beside what it names. */
export function SvgTag({ x, y, text, anchor = 'middle' }: { x: number; y: number; text: string; anchor?: 'start' | 'middle' | 'end' }) {
  const width = text.length * 8.4 + 10;
  const left = anchor === 'middle' ? x - width / 2 : anchor === 'end' ? x - width : x;
  return (
    <g>
      <rect x={left} y={y - 10} width={width} height={20} rx={3} fill="var(--accent)" />
      <text x={left + width / 2} y={y} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fontWeight={600} fill="var(--on-accent)">
        {text}
      </text>
    </g>
  );
}

/** Names A, B, C ... for the items of a list. After Z it carries on with A1, B1 ... */
export const letterName = (index: number) => String.fromCharCode(65 + (index % 26)) + (index >= 26 ? String(Math.floor(index / 26)) : '');

/** "A, B and C". */
export function list(names: string[]): string {
  if (names.length === 0) return 'nothing';
  if (names.length === 1) return names[0];
  return `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** A number with at most two decimals, and none when it is whole. */
export const num = (value: number) => (Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100));
