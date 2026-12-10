// Drawing pieces shared by the public-key pages: a number in a labelled box,
// the square-and-multiply ladder, and the rows of Euclid's table.

import type { ReactNode } from 'react';
import { Field, cx, inputClass, type Tone } from '../../components/ui';
import type { InverseTrace, PowTrace } from '../../labs/numberTheory';
import { Tag } from '../../structures/parts';

export type BoxTone = 'idle' | 'plain' | 'cipher' | 'key' | 'danger' | 'violet' | 'cyan' | 'done';

// Written out in full so Tailwind can see the class names.
const boxTone: Record<BoxTone, string> = {
  idle: 'border-line-strong bg-raised text-ink',
  plain: 'border-plain bg-plain-soft text-ink',
  cipher: 'border-cipher bg-cipher-soft text-ink',
  key: 'border-key bg-key-soft text-ink',
  danger: 'border-danger bg-danger-soft text-ink',
  violet: 'border-violet bg-violet-soft text-ink',
  cyan: 'border-cyan bg-cyan-soft text-ink',
  done: 'border-done bg-done text-on-signal',
};

/**
 * A number in a box with its name above. Without a value the box is drawn
 * empty and dashed: the value is not known yet. `current` marks the value the
 * step being shown has just worked out.
 */
export function NumBox({
  label,
  value,
  tone = 'idle',
  current,
  tag,
  hint,
}: {
  label: ReactNode;
  value?: ReactNode;
  tone?: BoxTone;
  current?: boolean;
  /** A short word pinned to the box, for example "secret". */
  tag?: string;
  /** One line under the box. */
  hint?: ReactNode;
}) {
  const empty = value === undefined;
  return (
    <div className="min-w-0">
      <div className="mb-1 flex min-h-5 flex-wrap items-center gap-1.5">
        <span className="font-mono text-sm text-ink-2">{label}</span>
        {tag && <Tag>{tag}</Tag>}
      </div>
      <div
        className={cx(
          'flex h-11 min-w-16 items-center justify-center rounded-lg border px-3 font-mono text-base font-semibold tabular-nums transition-colors duration-200',
          empty ? 'border-dashed border-line-strong text-muted' : current ? 'border-compare bg-compare text-on-signal' : boxTone[tone],
        )}
      >
        {empty ? '?' : value}
      </div>
      {hint && <div className="mt-1 text-sm text-muted">{hint}</div>}
    </div>
  );
}

/** A column of the board: one person, or the open channel between them. */
export function Lane({ title, hint, children }: { title: string; hint: string; children: ReactNode }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface px-4 py-3">
      <h3 className="m-0 text-base font-bold text-ink">{title}</h3>
      <p className="m-0 mb-3 text-sm text-muted">{hint}</p>
      <div className="flex flex-wrap items-start gap-x-3 gap-y-3">{children}</div>
    </div>
  );
}

const cellBase =
  'flex h-9 items-center justify-center rounded-md border px-1.5 font-mono text-sm font-semibold tabular-nums transition-colors duration-200';
const cellState = {
  waiting: 'border-dashed border-line-strong text-muted',
  known: 'border-line-strong bg-raised text-ink',
  current: 'border-compare bg-compare text-on-signal',
  result: 'border-done bg-done text-on-signal',
  skipped: 'border-line-strong bg-sunken text-muted',
};

/**
 * Square-and-multiply as a picture. One column per bit of the exponent, with
 * the lowest bit on the right, the way the number is written. `rows` is how
 * many bits have been dealt with so far.
 */
export function PowLadder({ name, trace, rows }: { name: string; trace: PowTrace; rows: number }) {
  const width = trace.modulus > 9999 ? 'w-[4.75rem]' : trace.modulus > 99 ? 'w-14' : 'w-11';
  const finished = rows >= trace.rows.length;
  return (
    <div className="min-w-0 rounded-lg border border-line bg-sunken px-4 py-3">
      <div className="mb-2 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="m-0 font-mono text-sm font-semibold text-ink">{name}</h3>
        <span className="text-sm text-muted">
          Exponent {trace.exponent} in binary is <span className="font-mono text-ink-2">{trace.binary}</span>. Bits are used from the right.
        </span>
      </div>
      <div className="scroll-thin overflow-x-auto pb-1">
        <div className="flex w-max gap-2">
          <div className="flex flex-col gap-1.5 pt-6 text-sm text-ink-2">
            <span className="flex h-9 items-center">Bit</span>
            <span className="flex h-9 items-center">Square a</span>
            <span className="flex h-9 items-center">Result y</span>
          </div>
          {/* Reversed so that bit 0 ends up on the right. */}
          <div className="flex flex-row-reverse gap-1.5">
            {trace.rows.map((row, index) => {
              const done = index < rows;
              const current = index === rows - 1;
              const last = index === trace.rows.length - 1;
              return (
                <div key={row.i} className={cx('flex flex-col gap-1.5', width)}>
                  <span className="h-[1.125rem] text-center font-mono text-xs text-muted">{row.i}</span>
                  <span className={cx(cellBase, current ? cellState.current : row.bit === 1 ? cellState.known : cellState.skipped)}>
                    {row.bit}
                  </span>
                  {/* a for this bit is known as soon as the bit before it has been squared. */}
                  <span className={cx(cellBase, index <= rows ? cellState.known : cellState.waiting)}>{index <= rows ? row.a : ''}</span>
                  <span
                    className={cx(
                      cellBase,
                      !done ? cellState.waiting : finished && last ? cellState.result : current ? cellState.current : cellState.known,
                    )}
                  >
                    {done ? row.y : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}

const signed = (n: number) => String(n).replace('-', '−');

/**
 * The extended Euclidean algorithm, one row at a time. Each row divides r1 by
 * r2 and carries t along; when the remainder reaches 0 the answer is in t2.
 */
export function EuclidRows({ trace, rows, title }: { trace: InverseTrace; rows: number; title: string }) {
  const columns = ['q', 'r1', 'r2', 'r', 't1', 't2', 't'] as const;
  return (
    <div className="min-w-0 rounded-lg border border-line bg-sunken px-4 py-3">
      <h3 className="m-0 mb-2 font-mono text-sm font-semibold text-ink">{title}</h3>
      <div className="scroll-thin overflow-x-auto pb-1">
        <div className="grid w-max grid-cols-7 gap-1.5">
          {columns.map((column) => (
            <span key={column} className="text-center font-mono text-sm text-ink-2">
              {column}
            </span>
          ))}
          {trace.rows.map((row, index) =>
            columns.map((column) => {
              const shown = index < rows;
              const current = index === rows - 1;
              // The answer sits in t2 of the last row.
              const answer = current && rows === trace.rows.length && column === 't2';
              return (
                <span
                  key={`${index}-${column}`}
                  className={cx(
                    cellBase,
                    'min-w-14',
                    !shown ? cellState.waiting : answer ? cellState.result : current ? cellState.current : cellState.known,
                  )}
                >
                  {shown ? signed(row[column]) : ''}
                </span>
              );
            }),
          )}
        </div>
      </div>
    </div>
  );
}

/** A labelled box for a whole number. The value stays text so it can be empty while the visitor types. */
export function IntField({
  label,
  value,
  onChange,
  help,
  tone,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: string;
  tone?: Tone;
}) {
  return (
    <Field label={label} help={help} tone={tone} className="max-w-60">
      <input
        type="number"
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={cx(inputClass, 'w-32')}
      />
    </Field>
  );
}

/** The row of example buttons at the foot of an input card. */
export function Examples({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="m-0 mb-2 text-sm font-medium text-ink">Try an example</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}
