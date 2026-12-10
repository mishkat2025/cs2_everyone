// Drawing pieces shared by the pages of this pack: a grid of bytes, the eight
// words of a SHA-256 state, a titled lane on the board, and the arrow between
// two stages of a calculation.

import type { ReactNode } from 'react';
import { cx } from '../../components/ui';
import { byteHex, wordHex } from './sha';

/** What a cell is, which decides its colour. The same names mean the same thing on all four pages. */
export type CellTone =
  | 'empty' // not worked out yet
  | 'zero' // filler that carries no information
  | 'idle'
  | 'current' // being worked on in this step
  | 'key'
  | 'plain'
  | 'cipher'
  | 'violet'
  | 'cyan'
  | 'done'
  | 'danger'
  | 'attack'; // bytes the attacker chose

// Written out in full so Tailwind can see the class names.
const cellClass: Record<CellTone, string> = {
  empty: 'border-dashed border-line text-muted',
  zero: 'border-line bg-raised text-muted',
  idle: 'border-line-strong bg-raised text-ink',
  current: 'border-compare bg-compare text-on-signal font-semibold',
  key: 'border-key bg-key-soft text-ink',
  plain: 'border-plain bg-plain-soft text-ink',
  cipher: 'border-cipher bg-cipher-soft text-ink',
  violet: 'border-violet bg-violet-soft text-ink',
  cyan: 'border-cyan bg-cyan-soft text-ink',
  done: 'border-done bg-done text-on-signal font-semibold',
  danger: 'border-danger bg-danger text-on-signal font-semibold',
  attack: 'border-danger bg-danger-soft text-ink',
};

/** A printable ASCII character, or undefined for anything else. */
const printable = (byte: number) => (byte > 32 && byte < 127 ? String.fromCharCode(byte) : undefined);

/**
 * Bytes in a grid, 16 to a row (8 when its box is narrower than 20rem, so two
 * hex digits always fit in a cell), each as two hex digits.
 * With `chars`, bytes that are ordinary text are shown as their character
 * instead, so one glyph in a cell is a letter and two are a byte in hex.
 */
export function ByteGrid({
  bytes,
  tone,
  label,
  chars,
}: {
  bytes: ArrayLike<number>;
  tone: (index: number) => CellTone;
  /** Read by screen readers in place of the cells. */
  label: string;
  chars?: boolean;
}) {
  // The column count follows the width of the lane, not of the window: lanes sit two to a row on wide screens.
  return (
    <div className="@container">
      <div role="img" aria-label={label} className="grid grid-cols-8 gap-0.5 @xs:grid-cols-16">
        {Array.from(bytes, (byte, index) => {
          const cell = tone(index);
          return (
            <span
              key={index}
              className={cx(
                'flex h-6 min-w-0 items-center justify-center rounded-sm border font-mono text-xs leading-none transition-colors duration-200',
                cellClass[cell],
              )}
            >
              {cell === 'empty' ? '' : ((chars && cell !== 'zero' && printable(byte)) ?? byteHex(byte))}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** The eight 32-bit words of a SHA-256 state, or of a finished hash, which is the same thing written out. */
export function WordRow({ words, tone, label }: { words: readonly number[]; tone: CellTone | ((index: number) => CellTone); label: string }) {
  // Four words to a row need about 20rem; a narrower lane gets two.
  return (
    <div className="@container">
      <div role="img" aria-label={label} className="grid grid-cols-2 gap-1 @xs:grid-cols-4">
        {words.map((word, index) => {
          const cell = typeof tone === 'function' ? tone(index) : tone;
          return (
            <span
              key={index}
              className={cx(
                'flex h-8 min-w-0 items-center justify-center rounded-md border font-mono text-sm transition-colors duration-200',
                cellClass[cell],
              )}
            >
              {cell === 'empty' ? '' : wordHex(word)}
            </span>
          );
        })}
      </div>
    </div>
  );
}

/** A titled box on the board: one party, or one stage of the calculation. */
export function Lane({
  title,
  hint,
  badge,
  className,
  children,
}: {
  title: string;
  hint?: string;
  /** A Tag shown beside the title, for example a verdict. */
  badge?: ReactNode;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cx('min-w-0 rounded-lg border border-line bg-surface p-3', className)}>
      <div className="mb-2.5 flex flex-wrap items-center gap-x-3 gap-y-1">
        <h3 className="m-0 text-sm font-semibold text-ink">{title}</h3>
        {hint && <span className="text-sm text-muted">{hint}</span>}
        {badge}
      </div>
      <div className="flex flex-col gap-2">{children}</div>
    </section>
  );
}

/** A small caption above a grid inside a lane. */
export function Caption({ children }: { children: ReactNode }) {
  return <p className="m-0 text-sm text-ink-2">{children}</p>;
}

/** A down arrow with the name of what happens on the way, for example "SHA-256". */
export function Flow({ children, active }: { children: ReactNode; active?: boolean }) {
  return (
    <div className="flex items-center gap-2 text-sm text-ink-2">
      <svg width="14" height="22" viewBox="0 0 14 22" aria-hidden="true" className="shrink-0">
        <path
          d="M7 1v18M2 14l5 6 5-6"
          fill="none"
          stroke={active ? 'var(--compare)' : 'var(--line-strong)'}
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          style={{ transition: 'stroke 0.2s' }}
        />
      </svg>
      <span>{children}</span>
    </div>
  );
}

/** The outcome of a check, in words and in colour: green for safe, pink-red for unsafe. */
export function Verdict({ good, children }: { good: boolean; children: ReactNode }) {
  return (
    <p
      className={cx(
        'm-0 rounded-md border px-3 py-2 text-sm font-semibold text-ink',
        good ? 'border-done bg-key-soft' : 'border-danger bg-danger-soft',
      )}
    >
      {children}
    </p>
  );
}

/** The eight bits of a byte in a row, with its name in front. A 1 is filled with the tone, a 0 is left pale. */
export function BitRow({ label, value, tone }: { label: string; value: number; tone: CellTone }) {
  return (
    <div className="flex items-center gap-2">
      <span className="w-24 shrink-0 text-sm text-ink-2">{label}</span>
      <span className="flex gap-0.5">
        {Array.from({ length: 8 }, (_, i) => {
          const bit = (value >> (7 - i)) & 1;
          return (
            <span
              key={i}
              className={cx(
                'flex h-7 w-6 items-center justify-center rounded-sm border font-mono text-sm leading-none transition-colors duration-200',
                cellClass[bit ? tone : 'zero'],
              )}
            >
              {bit}
            </span>
          );
        })}
      </span>
      <span className="font-mono text-sm text-ink-2">{byteHex(value)}</span>
    </div>
  );
}

/** The strip of example buttons at the foot of an input card. */
export function Examples({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="m-0 mb-2 text-sm font-medium text-ink-2">Try an example</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** A paragraph of explanation inside a card. */
export function Prose({ children }: { children: ReactNode }) {
  return <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">{children}</p>;
}

/** The board the pictures of this pack sit on. */
export function Board({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx('stage-grid min-w-0 rounded-xl border border-line p-3 sm:p-4', className)}>{children}</div>;
}
