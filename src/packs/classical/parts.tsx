// Drawing pieces shared by the classical cipher pages: a letter or number in
// a box, a matrix between brackets, the strip of examples and a paragraph.

import type { ReactNode } from 'react';
import { cx } from '../../components/ui';

/** What a box holds: plaintext (blue), ciphertext (orange), key material (green) or nothing special. */
export type Role = 'plain' | 'cipher' | 'key' | 'bar';

// Written out in full so Tailwind can see the class names.
const soft: Record<Role, string> = {
  plain: 'border-plain bg-plain-soft text-ink',
  cipher: 'border-cipher bg-cipher-soft text-ink',
  key: 'border-key bg-key-soft text-ink',
  bar: 'border-line-strong bg-raised text-ink',
};
const solid: Record<Role, string> = {
  plain: 'border-plain bg-plain text-on-signal',
  cipher: 'border-cipher bg-cipher text-on-signal',
  key: 'border-key bg-key text-on-signal',
  bar: 'border-line-strong bg-raised text-ink',
};
const dot: Record<Role, string> = {
  plain: 'bg-plain',
  cipher: 'bg-cipher',
  key: 'bg-key',
  bar: 'bg-bar',
};

const sizes = {
  sm: 'h-7 w-7 text-sm',
  md: 'h-9 w-9 text-base',
  lg: 'h-10 w-11 text-base',
};

/**
 * A letter or a number in a box. With no children it is drawn as an empty
 * dashed slot: a value that has not been worked out yet.
 */
export function Box({
  role = 'bar',
  filled,
  lit,
  dim,
  size = 'md',
  children,
}: {
  role?: Role;
  /** A solid fill instead of a pale one: used for the letters themselves. */
  filled?: boolean;
  /** The yellow outline that marks what the current step is looking at. */
  lit?: boolean;
  /** Faded: crossed out or not part of this step. */
  dim?: boolean;
  size?: keyof typeof sizes;
  children?: ReactNode;
}) {
  const empty = children === undefined || children === null || children === '';
  return (
    <span
      className={cx(
        'flex shrink-0 items-center justify-center rounded-md border font-mono font-semibold tabular-nums transition-colors duration-200',
        sizes[size],
        empty ? 'border-dashed border-line-strong text-muted' : filled ? solid[role] : soft[role],
        lit && 'outline-2 outline-offset-1 outline-compare',
        dim && 'opacity-35',
      )}
    >
      {children}
    </span>
  );
}

/** Square brackets round a matrix or a column of numbers. */
export function Brackets({ children }: { children: ReactNode }) {
  return (
    <div className="relative px-2.5 py-1">
      <span aria-hidden="true" className="absolute inset-y-0 left-0 w-2 rounded-l-sm border-y-2 border-l-2 border-ink-2" />
      {children}
      <span aria-hidden="true" className="absolute inset-y-0 right-0 w-2 rounded-r-sm border-y-2 border-r-2 border-ink-2" />
    </div>
  );
}

/** A sign between two parts of a sum: ×, =, mod 26. */
export function Sign({ children }: { children: ReactNode }) {
  return <span className="shrink-0 font-mono text-lg font-semibold whitespace-nowrap text-ink-2">{children}</span>;
}

/** The name of a row or a part of a picture, with the square that gives its colour. */
export function RowName({ role, children }: { role?: Role; children: ReactNode }) {
  return (
    <span className="flex items-center gap-1.5 text-sm whitespace-nowrap text-ink-2">
      {role && <span aria-hidden="true" className={cx('h-3 w-3 shrink-0 rounded-sm', dot[role])} />}
      {children}
    </span>
  );
}

/** The strip of ready-made inputs at the foot of an input card. */
export function Examples({ children, title = 'Try an example' }: { children: ReactNode; title?: string }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <span className="mb-2 block text-sm font-medium text-ink">{title}</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/** A paragraph of explanation inside a card. */
export function Prose({ children }: { children: ReactNode }) {
  return <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">{children}</p>;
}
