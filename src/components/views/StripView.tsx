// The view for every substitution cipher that works one letter at a time:
// additive, multiplicative, affine, the table cipher, autokey and Vigenère.
//
// It shows three things:
//   1. the plaintext alphabet above the ciphertext alphabet it maps to,
//   2. the whole message as a table that fills in from left to right,
//   3. the calculation for the current letter.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { getMotionPreference } from '../../motion';
import { motion } from 'motion/react';
import type { Mode, StripTrace } from '../../ciphers/types';
import { ALPHABET, two } from '../../ciphers/util';
import { Stage } from '../../structures/parts';
import { ArrowRightIcon } from '../Icons';
import { Chip, Panel, StepNote, cx, inputName, inputTone, outputName, outputTone } from '../ui';

const LETTERS = ALPHABET.split('');

interface Props {
  trace: StripTrace;
  /** Number of letters processed so far. */
  step: number;
  mode: Mode;
}

export function StripView({ trace, step, mode }: Props) {
  const current = step > 0 ? trace.steps[step - 1] : undefined;
  // Before the first step, show the mapping the first letter will use.
  const mapping = (current ?? trace.steps[0])?.mapping ?? ALPHABET.toUpperCase();
  const total = trace.steps.length;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <Stage>
        <AlphabetStrips mapping={mapping} active={current?.plainIndex} mode={mode} showNumbers={trace.showNumbers} />
      </Stage>

      {/* Side by side only on the widest screens, so the message table keeps as much width as it can. */}
      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_minmax(0,26rem)] 2xl:items-start">
        <Stage>
          <MessageTable trace={trace} step={step} mode={mode} />
        </Stage>

        <Panel title="This letter" hint={current ? `${step} of ${total}` : undefined}>
          {current ? (
            <div className="flex flex-wrap items-center gap-x-6 gap-y-3">
              <div className="flex items-center gap-3">
                <Chip tone={inputTone(mode)} large>
                  {current.inChar}
                </Chip>
                <span className="text-muted">
                  <ArrowRightIcon />
                </span>
                <Chip tone={outputTone(mode)} large>
                  {current.outChar}
                </Chip>
              </div>
              <p className="m-0 font-mono text-lg leading-snug text-ink">{current.calc}</p>
            </div>
          ) : (
            <p className="m-0 text-sm text-muted">The working for each letter is shown here.</p>
          )}
        </Panel>
      </div>

      <StepNote>
        {current
          ? `Letter ${step} of ${total}: ${inputName(mode).toLowerCase()} ${current.inChar} becomes ${outputName(mode).toLowerCase()} ${current.outChar}.`
          : 'Press play, or step forward, to follow the message one letter at a time.'}
      </StepNote>
    </div>
  );
}

/** The plaintext alphabet with the ciphertext alphabet underneath. */
function AlphabetStrips({
  mapping,
  active,
  mode,
  showNumbers,
}: {
  mapping: string;
  active: number | undefined;
  mode: Mode;
  showNumbers: boolean;
}) {
  const cell = 'flex h-12 items-center justify-center rounded-md border text-xl transition-colors duration-200';
  const idle = 'border-line-strong bg-raised text-ink-2';
  // Sticky, so the row names stay in view while the strip scrolls sideways on a small screen.
  const rowName = 'sticky left-0 z-10 bg-sunken pr-3 text-right font-sans text-sm whitespace-nowrap';

  // On a narrow screen the alphabet does not fit, so scroll the active letter into view.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = scroller.current;
    const activeCell = box?.querySelector<HTMLElement>('[data-active]');
    if (!box || !activeCell) return;
    const offset = activeCell.getBoundingClientRect().left - box.getBoundingClientRect().left;
    box.scrollTo({ left: box.scrollLeft + offset - box.clientWidth / 2, behavior: getMotionPreference() === 'full' ? 'smooth' : 'auto' });
  }, [active]);

  return (
    <div ref={scroller} className="scroll-thin overflow-x-auto pb-2">
      {/*
        Each letter gets an equal share of the width, so the strip spreads across
        the board. A letter never gets narrower than 1.875rem: below that, the strip scrolls.
      */}
      <div
        role="img"
        aria-label={`The plaintext alphabet above the ciphertext alphabet it maps to: ${LETTERS.map(
          (ch, i) => `${ch} to ${mapping[i]}`,
        ).join(', ')}.`}
        className="grid min-w-max grid-cols-[auto_repeat(26,minmax(1.875rem,1fr))] items-center gap-x-1 gap-y-1.5 font-mono"
      >
        {showNumbers && (
          <>
            <span className={cx(rowName, 'text-muted')}>Value</span>
            {LETTERS.map((_, i) => (
              <span key={i} className={cx('text-center text-sm tabular-nums', i === active ? 'font-semibold text-ink' : 'text-muted')}>
                {two(i)}
              </span>
            ))}
          </>
        )}

        <span className={cx(rowName, 'text-ink-2')}>Plaintext</span>
        {LETTERS.map((ch, i) => (
          <span
            key={ch}
            data-active={i === active ? '' : undefined}
            className={cx(cell, i === active ? 'border-plain bg-plain font-bold text-on-signal' : idle)}
          >
            {ch}
          </span>
        ))}

        <span className={rowName} />
        {LETTERS.map((_, i) => (
          <span key={i} aria-hidden="true" className="h-6 text-center text-xl leading-6 text-ink">
            {i === active ? (mode === 'encrypt' ? '↓' : '↑') : ''}
          </span>
        ))}

        <span className={cx(rowName, 'text-ink-2')}>Ciphertext</span>
        {mapping.split('').map((ch, i) => (
          // The key includes the letter, so a cell replays its fade-in whenever the mapping changes.
          <motion.span
            key={`${i}-${ch}`}
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.25 }}
            className={cx(cell, i === active ? 'border-cipher bg-cipher font-bold text-on-signal' : idle)}
          >
            {ch}
          </motion.span>
        ))}
      </div>
    </div>
  );
}

/** The whole message, one column per letter, filled in as the steps go by. */
function MessageTable({ trace, step, mode }: Props) {
  const scroller = useRef<HTMLDivElement>(null);
  const currentCell = useRef<HTMLTableCellElement>(null);

  // Keep the current letter in view when the message is wider than the screen.
  useEffect(() => {
    const box = scroller.current;
    const cell = currentCell.current;
    if (!box || !cell) return;
    box.scrollTo({ left: cell.offsetLeft - box.clientWidth / 2 + cell.clientWidth / 2, behavior: getMotionPreference() === 'full' ? 'smooth' : 'auto' });
  }, [step]);

  // The column of the letter being worked on is tinted yellow from top to bottom. The tint is one band laid
  // behind the table, so it can glide from letter to letter (a cell's own background could only jump).
  const table = useRef<HTMLTableElement>(null);
  const [band, setBand] = useState<{ left: number; width: number; height: number; glide: boolean }>();
  const placed = useRef(false);
  useLayoutEffect(() => {
    // glide: move there smoothly. Only from one letter to the next; a first appearance or a resize just places it.
    const place = (glide: boolean) => {
      const cell = currentCell.current;
      const whole = table.current;
      const next = cell && whole ? { left: whole.offsetLeft + cell.offsetLeft, width: cell.offsetWidth, height: whole.offsetHeight, glide } : undefined;
      placed.current = !!next;
      // Keep the band as it is when nothing moved (the resize watcher also reports once when it starts).
      setBand((old) => (old && next && old.left === next.left && old.width === next.width && old.height === next.height ? old : next));
    };
    place(placed.current);
    // The columns change width with the board, so measure again when it is resized.
    if (!table.current || typeof ResizeObserver !== 'function') return;
    const watcher = new ResizeObserver(() => place(false));
    watcher.observe(table.current);
    return () => watcher.disconnect();
  }, [step, trace]);

  const done = (i: number) => i < step;
  const columnClass = (_i: number) => 'w-14 px-0 py-1.5 text-center';
  // w-px with nowrap keeps the name column as narrow as its words, so any spare width goes to the letters.
  const label = 'sticky left-0 z-10 w-px bg-sunken py-1.5 pr-4 text-left font-sans text-sm font-medium whitespace-nowrap';
  const waiting = <span className="text-muted">·</span>;

  return (
    <div ref={scroller} className="scroll-thin relative isolate overflow-x-auto pb-2">
      <span
        aria-hidden="true"
        className={cx(
          'pointer-events-none absolute top-0 left-0 -z-10 bg-compare/20 ease-(--ease-standard)',
          band?.glide && 'transition-[translate] duration-(--step-transition,var(--duration-base))',
          !band && 'opacity-0',
        )}
        style={band && { width: band.width, height: band.height, translate: band.left + 'px 0' }}
      />
      {/*
        The table fills the board, but each column stops growing at about 4.5rem,
        so a short message is spread out without its letters drifting apart.
        A long message is wider than the board and scrolls.
      */}
      <table
        ref={table}
        className="w-full border-collapse font-mono text-base"
        style={{ maxWidth: `${9 + trace.steps.length * 4.5}rem` }}
        aria-label="The message, one column for each letter"
      >
        <tbody>
          <tr>
            <th scope="row" className={cx(label, 'text-ink-2')}>
              {inputName(mode)}
            </th>
            {trace.steps.map((s, i) => (
              <td key={i} ref={i === step - 1 ? currentCell : undefined} className={columnClass(i)}>
                <Chip tone={inputTone(mode)} large>
                  {s.inChar}
                </Chip>
              </td>
            ))}
          </tr>

          {trace.showNumbers && (
            <tr>
              <th scope="row" className={cx(label, 'text-muted')}>
                {mode === 'encrypt' ? 'P value' : 'C value'}
              </th>
              {trace.steps.map((s, i) => (
                <td key={i} className={cx(columnClass(i), 'text-ink-2 tabular-nums')}>
                  {two(s.inNum)}
                </td>
              ))}
            </tr>
          )}

          {trace.keyStream !== 'none' && (
            <tr>
              <th scope="row" className={cx(label, 'text-ink-2')}>
                Key stream
              </th>
              {trace.steps.map((s, i) => (
                <td key={i} className={cx(columnClass(i), 'tabular-nums')}>
                  {trace.keyStream === 'upfront' || done(i) ? (
                    <span className="inline-flex flex-col items-center leading-tight">
                      <Chip tone="key" large>
                        {s.keyChar ?? two(s.keyNum ?? 0)}
                      </Chip>
                      {/* The autokey's first key is a plain number with no letter, so label it k₁. */}
                      <span className="mt-1 text-sm text-ink-2">{s.keyChar ? two(s.keyNum ?? 0) : 'k₁'}</span>
                    </span>
                  ) : (
                    waiting
                  )}
                </td>
              ))}
            </tr>
          )}

          {trace.showNumbers && (
            <tr>
              <th scope="row" className={cx(label, 'text-muted')}>
                {mode === 'encrypt' ? 'C value' : 'P value'}
              </th>
              {trace.steps.map((s, i) => (
                <td key={i} className={cx(columnClass(i), 'text-ink-2 tabular-nums')}>
                  {done(i) ? two(s.outNum) : waiting}
                </td>
              ))}
            </tr>
          )}

          <tr>
            <th scope="row" className={cx(label, 'text-ink-2')}>
              {outputName(mode)}
            </th>
            {trace.steps.map((s, i) => (
              <td key={i} className={columnClass(i)}>
                {done(i) ? (
                  <motion.span
                    className="inline-block"
                    initial={{ scale: 0.5, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.2 }}
                  >
                    <Chip tone={outputTone(mode)} large>
                      {s.outChar}
                    </Chip>
                  </motion.span>
                ) : (
                  <span className="inline-block h-10 leading-10 text-muted">·</span>
                )}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}
