// The picture every string page shares: the text as a row of letter boxes with
// their positions, and the pattern as a second row that slides along under it.
// Rows of extra values (a table, the letters' numbers) can sit under either
// row and move with it, coloured bands under the text mark stretches of it,
// and an arrow shows how far the pattern has just jumped.
//
// It is one CSS grid: column 1 holds the row names and letter k sits in
// column k + 2. The pattern is a block that spans its columns and uses the
// same columns (a subgrid), so its letters always line up with the text.

import { motion } from 'motion/react';
import { useId, type CSSProperties } from 'react';
import { cx } from '../../components/ui';
import { Tag } from '../../structures/parts';
import type { Tone, Tones } from './search';

// Written out in full so Tailwind can see the class names.
export const boxClass: Record<Tone, string> = {
  idle: 'border-line-strong bg-raised text-ink',
  look: 'border-compare bg-compare text-on-signal',
  match: 'border-done bg-done text-on-signal',
  mismatch: 'border-swap bg-swap text-on-signal',
  known: 'border-done bg-key-soft text-ink',
  faded: 'border-line bg-sunken text-muted',
  output: 'border-cipher bg-cipher-soft text-ink',
  empty: 'border-dashed border-line-strong text-muted',
};

export type BandTone = 'look' | 'found' | 'output' | 'plain' | 'wrong';

const bandClass: Record<BandTone, string> = {
  look: 'border-compare bg-compare text-on-signal',
  found: 'border-done bg-done text-on-signal',
  output: 'border-cipher bg-cipher text-on-signal',
  plain: 'border-plain bg-plain text-on-signal',
  wrong: 'border-swap bg-swap text-on-signal',
};

/** A row of small boxes under the text or the pattern, one per letter: a table, the letters' values ... */
export interface ValueRow {
  label: string;
  values: string[];
  tones?: Tones;
}

/** A stretch of the text marked by a coloured bar, for example a match or the best answer so far. */
export interface Band {
  from: number;
  length: number;
  tone: BandTone;
  text: string;
}

export interface BandRow {
  label: string;
  bands: Band[];
}

export interface StripPattern {
  label?: string;
  letters: string;
  shift: number;
  tones?: Tones;
  /** Rows that slide with the pattern, for example its failure table. */
  rows?: ValueRow[];
  /** Pointer names shown under pattern letters. */
  tags?: Record<number, string>;
}

export interface StripProps {
  /** Read out by screen readers in place of the picture. */
  label: string;
  text: string;
  textLabel?: string;
  textTones?: Tones;
  /** Pointer names shown over text letters. */
  tags?: Record<number, string>;
  textRows?: ValueRow[];
  bandRows?: BandRow[];
  /** A yellow frame round a stretch of the text, for example the window being hashed. */
  frame?: { from: number; length: number };
  pattern?: StripPattern;
  /** The pattern has just moved: from where to where its first letter went. */
  jump?: { from: number; to: number };
  /**
   * The fewest letter columns to draw. Pages pass the most any step of the run
   * needs (a pattern hanging off the end, an output longer than the input), so
   * the boxes keep the same size and place from the first step to the last.
   */
  columns?: number;
}

const at = (column: number) => column + 2;

export function Strip({ label, text, textLabel = 'Text', textTones = {}, tags = {}, textRows = [], bandRows = [], frame, pattern, jump, columns: reserved = 0 }: StripProps) {
  const columns = Math.max(text.length, pattern ? pattern.shift + pattern.letters.length : 0, reserved, 1);

  // Row numbers in the grid, top to bottom.
  let next = 1;
  const tagRow = next++;
  const textRow = next++;
  const indexRow = next++;
  const valueRows = textRows.map(() => next++);
  const bandRowAt = bandRows.map(() => next++);
  const jumpRow = pattern ? next++ : 0;
  const patternRow = pattern ? next : 0;
  const patternRowCount = pattern ? 3 + (pattern.rows?.length ?? 0) : 0;

  return (
    <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line px-3 py-4 sm:px-5 sm:py-5">
      <div
        role="img"
        aria-label={label}
        className="grid justify-center-safe gap-x-1.5 gap-y-1"
        style={{ gridTemplateColumns: `max-content repeat(${columns}, minmax(2.25rem, 3.5rem))` }}
      >
        {/* Pointer names over the text. */}
        <RowName row={tagRow} className="h-6" />
        {Object.entries(tags).map(([column, name]) => (
          <span key={`tag-${column}`} className="flex items-end justify-center" style={{ gridRow: tagRow, gridColumn: at(Number(column)) }}>
            <Tag>{name}</Tag>
          </span>
        ))}

        {/* The text and its positions. */}
        <RowName row={textRow}>{textLabel}</RowName>
        {[...text].map((letter, k) => (
          <LetterBox key={`t-${k}`} letter={letter} tone={textTones[k] ?? 'idle'} style={{ gridRow: textRow, gridColumn: at(k) }} />
        ))}
        <RowName row={indexRow} />
        {[...text].map((_, k) => (
          <span key={`ti-${k}`} className="text-center font-mono text-xs text-muted tabular-nums" style={{ gridRow: indexRow, gridColumn: at(k) }}>
            {k}
          </span>
        ))}

        {textRows.map((row, r) => (
          <ValueCells key={`tr-${row.label}`} row={row} gridRow={valueRows[r]} />
        ))}

        {bandRows.map((row, r) => (
          <BandCells key={`br-${row.label}`} row={row} gridRow={bandRowAt[r]} />
        ))}

        {frame && frame.length > 0 && (
          <motion.span
            layout="position"
            transition={{ type: 'spring', stiffness: 320, damping: 32 }}
            aria-hidden="true"
            className="pointer-events-none -m-1 rounded-lg border-2 border-compare"
            style={{ gridRow: `${textRow} / span ${2 + textRows.length}`, gridColumn: `${at(frame.from)} / span ${frame.length}` }}
          />
        )}

        {pattern && (
          <>
            <RowName row={jumpRow} className="h-7" />
            {jump && jump.from !== jump.to && <JumpArrow from={jump.from} to={jump.to} row={jumpRow} />}

            <RowName row={patternRow}>{pattern.label ?? 'Pattern'}</RowName>
            <RowName row={patternRow + 1} />
            {pattern.rows?.map((row, r) => (
              <RowName key={`pn-${row.label}`} row={patternRow + 2 + r}>
                {row.label}
              </RowName>
            ))}
            <RowName row={patternRow + patternRowCount - 1} className="h-6" />

            {pattern.letters.length > 0 && (
              // layout="position" slides the block to its new columns whenever the shift changes.
              <motion.div
                layout="position"
                transition={{ type: 'spring', stiffness: 320, damping: 32 }}
                className="grid grid-cols-subgrid grid-rows-subgrid"
                style={{
                  gridColumn: `${at(pattern.shift)} / span ${pattern.letters.length}`,
                  gridRow: `${patternRow} / span ${patternRowCount}`,
                }}
              >
                {[...pattern.letters].map((letter, j) => (
                  <LetterBox key={`p-${j}`} letter={letter} tone={pattern.tones?.[j] ?? 'idle'} style={{ gridRow: 1, gridColumn: j + 1 }} />
                ))}
                {[...pattern.letters].map((_, j) => (
                  <span key={`pi-${j}`} className="text-center font-mono text-xs text-muted tabular-nums" style={{ gridRow: 2, gridColumn: j + 1 }}>
                    {j}
                  </span>
                ))}
                {pattern.rows?.map((row, r) =>
                  [...pattern.letters].map((_, j) => (
                    <ValueBox key={`pr-${r}-${j}`} value={row.values[j] ?? ''} tone={row.tones?.[j]} style={{ gridRow: 3 + r, gridColumn: j + 1 }} />
                  )),
                )}
                {Object.entries(pattern.tags ?? {}).map(([j, name]) => (
                  <span key={`pt-${j}`} className="flex items-start justify-center" style={{ gridRow: patternRowCount, gridColumn: Number(j) + 1 }}>
                    <Tag>{name}</Tag>
                  </span>
                ))}
              </motion.div>
            )}
          </>
        )}
      </div>
    </div>
  );
}

/** The name of a row, in the first column. Also gives an empty row its height. */
function RowName({ row, className, children }: { row: number; className?: string; children?: string }) {
  return (
    <span className={cx('flex items-center pr-2 text-sm whitespace-nowrap text-muted', className)} style={{ gridRow: row, gridColumn: 1 }}>
      {children}
    </span>
  );
}

/** One letter in a square box. */
export function LetterBox({ letter, tone, style }: { letter: string; tone: Tone; style?: CSSProperties }) {
  return (
    <span
      className={cx(
        'flex aspect-square w-full items-center justify-center rounded-md border font-mono text-lg font-semibold transition-colors duration-200',
        boxClass[tone],
      )}
      style={style}
    >
      {letter}
    </span>
  );
}

function ValueBox({ value, tone = 'idle', style }: { value: string; tone?: Tone; style?: CSSProperties }) {
  return (
    <span
      className={cx(
        'flex h-8 w-full items-center justify-center rounded-md border font-mono text-sm font-semibold tabular-nums transition-colors duration-200',
        value === '' && tone === 'idle' ? boxClass.empty : boxClass[tone],
      )}
      style={style}
    >
      {value}
    </span>
  );
}

function ValueCells({ row, gridRow }: { row: ValueRow; gridRow: number }) {
  return (
    <>
      <RowName row={gridRow}>{row.label}</RowName>
      {row.values.map((value, k) => (
        <ValueBox key={k} value={value} tone={row.tones?.[k]} style={{ gridRow, gridColumn: at(k) }} />
      ))}
    </>
  );
}

function BandCells({ row, gridRow }: { row: BandRow; gridRow: number }) {
  return (
    <>
      <RowName row={gridRow} className="h-7">
        {row.label}
      </RowName>
      {row.bands.map((band) => (
        <span
          key={`${band.from}-${band.length}-${band.text}`}
          className={cx(
            'flex h-7 min-w-0 items-center justify-center overflow-hidden rounded-md border px-1 font-mono text-xs font-semibold whitespace-nowrap transition-colors duration-200',
            bandClass[band.tone],
          )}
          style={{ gridRow, gridColumn: `${at(band.from)} / span ${Math.max(1, band.length)}` }}
        >
          {band.text}
        </span>
      ))}
    </>
  );
}

/** An arrow from the pattern's old first column to its new one, with the distance written above it. */
function JumpArrow({ from, to, row }: { from: number; to: number; row: number }) {
  // An id of our own for the arrowhead, made safe for use inside url(#...).
  const marker = `jump-${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const left = Math.min(from, to);
  const span = Math.abs(to - from) + 1;
  // From the middle of the first column to the middle of the last one.
  const inset = 50 / span;
  const [x1, x2] = to > from ? [inset, 100 - inset] : [100 - inset, inset];
  const distance = to - from;

  return (
    <span className="flex min-w-0 flex-col items-center justify-end" style={{ gridRow: row, gridColumn: `${at(left)} / span ${span}` }}>
      <span className="font-mono text-xs leading-4 font-semibold text-ink-2">
        {distance > 0 ? `+${distance}` : distance}
      </span>
      <svg className="block h-3 w-full overflow-visible" aria-hidden="true">
        <defs>
          <marker id={marker} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse">
            <path d="M0 0 L10 5 L0 10 z" fill="var(--ink-2)" />
          </marker>
        </defs>
        {/* Drawn in ink, not a signal colour: it shows a move, not the state of a letter. */}
        <line x1={`${x1}%`} y1="6" x2={`${x2}%`} y2="6" stroke="var(--ink-2)" strokeWidth={2.5} strokeLinecap="round" markerEnd={`url(#${marker})`} />
      </svg>
    </span>
  );
}
