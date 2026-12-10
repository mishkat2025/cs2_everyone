// Drawing pieces shared by the stream cipher pages: a bit in a box, a byte in
// a box, a row label with its colour, and the "Try an example" strip.

import type { ReactNode } from 'react';
import { cx } from '../../components/ui';
import { Tag } from '../../structures/parts';
import { bitsOf, glyph, hex2 } from './bytes';

/** The roles a value can play on these pages, each with its own colour. */
export type Role = 'plain' | 'key' | 'cipher' | 'violet' | 'cyan' | 'bar';

// Written out in full so Tailwind can see the class names.
const bitOne: Record<Role, string> = {
  plain: 'border-plain bg-plain text-on-signal',
  key: 'border-key bg-key text-on-signal',
  cipher: 'border-cipher bg-cipher text-on-signal',
  violet: 'border-violet bg-violet text-on-signal',
  cyan: 'border-cyan bg-cyan text-on-signal',
  bar: 'border-bar bg-bar text-ink',
};
const soft: Record<Role, string> = {
  plain: 'border-plain bg-plain-soft text-ink',
  key: 'border-key bg-key-soft text-ink',
  cipher: 'border-cipher bg-cipher-soft text-ink',
  violet: 'border-violet bg-violet-soft text-ink',
  cyan: 'border-cyan bg-cyan-soft text-ink',
  bar: 'border-line-strong bg-raised text-ink',
};
const dot: Record<Role, string> = {
  plain: 'bg-plain',
  key: 'bg-key',
  cipher: 'bg-cipher',
  violet: 'bg-violet',
  cyan: 'bg-cyan',
  bar: 'bg-bar',
};

const EMPTY = 'border-dashed border-line-strong text-muted';
const LIT = 'outline-2 outline-offset-1 outline-compare';

/**
 * One bit. A 1 is a solid square and a 0 a pale one, so a row of bits reads
 * as a pattern as well as digits. Pass no bit for a place not yet filled in.
 */
export function BitBox({ bit, role, lit }: { bit?: number; role: Role; lit?: boolean }) {
  return (
    <span
      className={cx(
        'flex h-8 w-7 shrink-0 items-center justify-center rounded-sm border font-mono text-sm font-semibold transition-colors duration-200',
        bit === undefined ? EMPTY : bit ? bitOne[role] : soft[role],
        lit && LIT,
      )}
    >
      {bit ?? ''}
    </span>
  );
}

/** A byte, a hex digit or a character in a box. Pass no children for a place not yet filled in. */
export function DataBox({
  role,
  lit,
  wide,
  children,
}: {
  role: Role;
  lit?: boolean;
  /** Room for eight hex digits instead of two. */
  wide?: boolean;
  children?: ReactNode;
}) {
  const empty = children === undefined || children === null || children === '';
  return (
    <span
      className={cx(
        'flex h-8 shrink-0 items-center justify-center rounded-sm border px-1 font-mono text-sm font-semibold transition-colors duration-200',
        wide ? 'w-24' : 'w-8',
        empty ? EMPTY : soft[role],
        lit && LIT,
      )}
    >
      {children}
    </span>
  );
}

/** The name of a row of boxes, with the square that gives its colour. */
export function RowName({ role, children }: { role?: Role; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 text-sm whitespace-nowrap text-ink-2">
      {role && <span aria-hidden="true" className={cx('h-3 w-3 shrink-0 rounded-sm', dot[role])} />}
      {children}
    </span>
  );
}

/**
 * One named row of boxes. Rows stacked under each other line up, because
 * the name always takes the same width and every box is the same size.
 */
export function StripRow({ name, role, children }: { name: string; role?: Role; children: ReactNode }) {
  return (
    <div className="flex items-center gap-1">
      <span className="w-36 shrink-0">
        <RowName role={role}>{name}</RowName>
      </span>
      {children}
    </div>
  );
}

/** The scrolling board a set of StripRows sits on. */
export function Strip({ children, label }: { children: ReactNode; label: string }) {
  return (
    <div className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4" role="group" aria-label={label}>
      <div className="flex w-max flex-col gap-1.5">{children}</div>
    </div>
  );
}

/** A box-sized gap, for a row that has nothing in this column. */
export function Gap({ wide }: { wide?: boolean }) {
  return <span aria-hidden="true" className={cx('h-8 shrink-0', wide ? 'w-24' : 'w-8')} />;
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
 * One character of the message: its bits, the pad or keystream bits under
 * them, and the result bits filling in.
 */
export function ByteBlock({
  index,
  message,
  pad,
  cipher,
  shown,
  lit,
  current,
}: {
  index: number;
  message: number;
  pad: number;
  cipher: number;
  /** How many result bits have been worked out so far, 0 to 8. */
  shown: number;
  /** The bit being worked on, or -1. */
  lit: number;
  current: boolean;
}) {
  const rows = [
    { role: 'plain' as const, bits: bitsOf(message), value: hex2(message), upTo: 8 },
    { role: 'key' as const, bits: bitsOf(pad), value: hex2(pad), upTo: 8 },
    { role: 'cipher' as const, bits: bitsOf(cipher), value: shown === 8 ? hex2(cipher) : '', upTo: shown },
  ];
  return (
    <div
      className={cx(
        'rounded-lg border bg-surface p-3 transition-colors duration-200',
        current ? 'border-compare' : 'border-line',
      )}
    >
      <div className="mb-2 flex items-center gap-2">
        <span className="font-mono text-xl leading-none font-semibold text-ink">{glyph(message)}</span>
        <span className="text-sm text-muted">byte {index}</span>
        {current && <Tag>now</Tag>}
      </div>
      <div className="flex flex-col gap-1">
        {rows.map((row, r) => (
          <div key={row.role} className={cx('flex items-center gap-1', r === 2 && 'border-t border-line-strong pt-1')}>
            {row.bits.map((bit, b) => (
              <BitBox key={b} role={row.role} bit={b < row.upTo ? bit : undefined} lit={b === lit} />
            ))}
            <span className="w-7 pl-1 font-mono text-sm text-ink-2">{row.value}</span>
          </div>
        ))}
      </div>
    </div>
  );
}
