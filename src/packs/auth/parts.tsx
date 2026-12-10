// Drawing pieces shared by the authentication pages: a value in a coloured
// box, a named row of a picture, an on/off switch and the "Try an example" strip.

import type { ReactNode } from 'react';
import { Segmented, cx } from '../../components/ui';
import { Tag } from '../../structures/parts';

/** What a box is showing. The colours mean the same on every page of the site. */
export type BoxTone = 'plain' | 'cipher' | 'key' | 'violet' | 'cyan' | 'bar' | 'now' | 'done' | 'danger' | 'empty';

// Written out in full so Tailwind can see the class names.
const boxClass: Record<BoxTone, string> = {
  plain: 'border-plain bg-plain-soft text-ink',
  cipher: 'border-cipher bg-cipher-soft text-ink',
  key: 'border-key bg-key-soft text-ink',
  violet: 'border-violet bg-violet-soft text-ink',
  cyan: 'border-cyan bg-cyan-soft text-ink',
  bar: 'border-line-strong bg-raised text-ink',
  now: 'border-compare bg-compare text-on-signal',
  done: 'border-done bg-done text-on-signal',
  danger: 'border-danger bg-danger-soft text-ink',
  empty: 'border-dashed border-line-strong text-muted',
};

const boxSize = {
  bit: 'h-7 w-5 text-sm',
  byte: 'h-8 w-8 text-sm',
  digit: 'h-11 w-9 text-xl',
  free: 'h-8 px-2 text-sm',
};

/**
 * A byte, a bit, a digit or a short value in a box. Pass no children for a
 * place not yet filled in. `index` is the small position number above it.
 */
export function Box({
  tone,
  size = 'byte',
  index,
  struck,
  children,
}: {
  tone: BoxTone;
  size?: keyof typeof boxSize;
  index?: number | string;
  /** Draws a line through the value: it has been cleared or thrown away. */
  struck?: boolean;
  children?: ReactNode;
}) {
  const empty = children === undefined || children === null || children === '';
  const box = (
    <span
      className={cx(
        'flex shrink-0 items-center justify-center rounded-sm border font-mono font-semibold tabular-nums transition-colors duration-200',
        boxSize[size],
        boxClass[empty ? 'empty' : tone],
        struck && 'line-through',
      )}
    >
      {children}
    </span>
  );
  if (index === undefined) return box;
  return (
    <span className="flex shrink-0 flex-col items-center gap-0.5">
      <span className="font-mono text-xs leading-none text-muted">{index}</span>
      {box}
    </span>
  );
}

/**
 * One named row of a picture. The row being worked on carries a "now" tag
 * and a yellow edge, so the eye is led down the picture as the steps play.
 */
export function Row({ name, hint, now, children }: { name: string; hint?: ReactNode; now?: boolean; children: ReactNode }) {
  return (
    <div className={cx('min-w-0 border-l-2 py-1 pl-3 transition-colors duration-200', now ? 'border-compare' : 'border-line-strong')}>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-semibold text-ink">{name}</span>
        {now && <Tag>now</Tag>}
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

/** A switch with its name above it, for turning a defence or a mistake on and off. */
export function Toggle({
  label,
  on,
  onChange,
  help,
  onLabel = 'On',
  offLabel = 'Off',
}: {
  label: string;
  on: boolean;
  onChange: (on: boolean) => void;
  help?: string;
  onLabel?: string;
  offLabel?: string;
}) {
  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      <Segmented
        label={label}
        options={[
          { id: 'off', label: offLabel },
          { id: 'on', label: onLabel },
        ]}
        current={on ? 'on' : 'off'}
        onChange={(id) => onChange(id === 'on')}
      />
      {help && <span className="mt-1.5 block max-w-[34ch] text-sm text-muted">{help}</span>}
    </div>
  );
}

/** The strip of ready-made inputs at the foot of an input card. */
export function Examples({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <span className="mb-2 block text-sm font-medium text-ink">Try an example</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** A paragraph of explanation inside a card. */
export function Prose({ children }: { children: ReactNode }) {
  return <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">{children}</p>;
}

/**
 * The outcome of a run, in a box with a coloured edge: green when the system
 * did the right thing, pink-red when the attacker got what they wanted.
 */
export function Verdict({ good, title, children }: { good: boolean; title: string; children: ReactNode }) {
  return (
    <div className={cx('rounded-lg border border-l-4 px-4 py-3 transition-colors duration-200', good ? 'border-done bg-key-soft' : 'border-danger bg-danger-soft')}>
      <p className="m-0 text-base font-semibold text-ink">{title}</p>
      <p className="m-0 mt-1 max-w-[72ch] text-sm leading-relaxed text-ink-2">{children}</p>
    </div>
  );
}
