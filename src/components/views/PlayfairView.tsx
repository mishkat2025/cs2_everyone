// The Playfair view: the 5×5 key square on the left, and the rule that
// applies to the current pair of letters on the right.

import { motion } from 'motion/react';
import type { Mode, PlayfairStep, PlayfairTrace, Pos } from '../../ciphers/types';
import { Stage } from '../../structures/parts';
import { GlideBand } from '../GlideBand';
import { ArrowRightIcon } from '../Icons';
import { Chip, Panel, StepNote, cx, inputTone, outputTone, ringTone, softTone } from '../ui';

const samePos = (a: Pos, b: Pos) => a[0] === b[0] && a[1] === b[1];

/**
 * The area to outline: the whole row, the whole column, or the rectangle
 * between the two letters. Every cell is a fifth of the square, so the
 * outline is given in percent and grows with the square.
 */
function outlineFor(step: PlayfairStep) {
  const [a, b] = step.inPos;
  let top = Math.min(a[0], b[0]);
  let bottom = Math.max(a[0], b[0]);
  let left = Math.min(a[1], b[1]);
  let right = Math.max(a[1], b[1]);
  if (step.rule === 'row') [left, right] = [0, 4];
  if (step.rule === 'column') [top, bottom] = [0, 4];
  return {
    top: `${top * 20}%`,
    left: `${left * 20}%`,
    width: `${(right - left + 1) * 20}%`,
    height: `${(bottom - top + 1) * 20}%`,
  };
}

function ruleText(rule: PlayfairStep['rule'], mode: Mode): { title: string; text: string } {
  const encrypting = mode === 'encrypt';
  if (rule === 'row') {
    return {
      title: 'Same row',
      text: encrypting
        ? 'Both letters are in the same row. Take the letter to the right of each one, going back to the start of the row at the end.'
        : 'Both letters are in the same row. Take the letter to the left of each one, going to the end of the row from the start.',
    };
  }
  if (rule === 'column') {
    return {
      title: 'Same column',
      text: encrypting
        ? 'Both letters are in the same column. Take the letter below each one, going back to the top from the bottom.'
        : 'Both letters are in the same column. Take the letter above each one, going to the bottom from the top.',
    };
  }
  return {
    title: 'Rectangle',
    text: 'The letters are in different rows and columns, so they are two corners of a rectangle. Each letter is replaced by the other corner in its own row.',
  };
}

export function PlayfairView({ trace, step, mode }: { trace: PlayfairTrace; step: number; mode: Mode }) {
  const current = step > 0 ? trace.steps[step - 1] : undefined;
  const inTone = inputTone(mode);
  const outTone = outputTone(mode);
  const rule = current && ruleText(current.rule, mode);
  const total = trace.steps.length;

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,30rem)_minmax(0,1fr)] xl:items-start 2xl:grid-cols-[minmax(0,36rem)_minmax(0,1fr)]">
        {/* The key square */}
        <Stage caption="The key square. The letters i and j share a cell.">
          <div
            className="relative mx-auto grid w-full max-w-[26rem] grid-cols-5 2xl:max-w-[32rem]"
            role="img"
            aria-label={squareLabel(trace.square)}
          >
            {trace.square.split('').map((ch, index) => {
              const pos: Pos = [Math.floor(index / 5), index % 5];
              const isInput = current?.inPos.some((p) => samePos(p, pos));
              const isOutput = current?.outPos.some((p) => samePos(p, pos));
              return (
                // The padding is the space between the cells, so each cell is exactly a fifth of the square.
                <div key={ch} className="p-1">
                  <div
                    className={cx(
                      'flex aspect-square items-center justify-center rounded-md border font-mono text-xl transition-colors duration-200 sm:text-3xl 2xl:text-4xl',
                      isOutput ? softTone[outTone] : isInput ? softTone[inTone] : 'border-line-strong bg-raised text-ink-2',
                      (isInput || isOutput) && 'font-bold text-ink ring-2',
                      // A cell can be both: the ring shows it was typed in, the fill shows it is also a result.
                      isInput ? ringTone[inTone] : isOutput && ringTone[outTone],
                    )}
                  >
                    {(ch === 'i' ? 'i/j' : ch).toUpperCase()}
                  </div>
                </div>
              );
            })}
            {current && (
              <motion.div
                className="pointer-events-none absolute rounded-lg border-2 border-dashed border-compare"
                initial={false}
                animate={outlineFor(current)}
                transition={{ type: 'spring', stiffness: 260, damping: 28 }}
              />
            )}
          </div>
        </Stage>

        <div className="flex min-w-0 flex-col gap-4">
          {/* The rule for the current pair */}
          <Panel title="This pair" hint={current ? `${step} of ${total}` : undefined}>
            {current && rule ? (
              <>
                <div className="flex flex-wrap items-center gap-3">
                  <Chip tone={inTone} large>
                    {current.input}
                  </Chip>
                  <span className="text-muted">
                    <ArrowRightIcon />
                  </span>
                  <Chip tone={outTone} large>
                    {current.result}
                  </Chip>
                  <span className="text-base font-semibold text-ink">{rule.title}</span>
                </div>
                <p className="m-0 mt-3 font-mono text-lg leading-snug text-ink">
                  {current.input[0]} → {current.result[0]}
                  <span className="mx-3 text-muted">·</span>
                  {current.input[1]} → {current.result[1]}
                </p>
              </>
            ) : (
              <p className="m-0 text-sm text-muted">The rule for each pair is shown here.</p>
            )}
          </Panel>

          {/* Every pair in the message */}
          <Panel title="All the pairs" hint={`${Math.min(step, total)} of ${total} done`}>
            <ol className="relative isolate m-0 flex list-none flex-wrap gap-2 p-0">
              {/* Marks the pair being worked on, and glides from pair to pair. */}
              <GlideBand as="li" watch={`${step}:${total}`} className="rounded-lg border border-compare bg-compare/20" />
              {trace.steps.map((s, i) => (
                <li
                  key={i}
                  data-now={i === step - 1 ? '' : undefined}
                  // The current pair's own border goes clear, so the band's yellow one shows in its place.
                  className={cx('flex items-center gap-2 rounded-lg border px-2 py-1.5 transition-colors', i === step - 1 ? 'border-transparent' : 'border-line')}
                >
                  <Chip tone={inTone} large>
                    {s.input}
                  </Chip>
                  <span className="text-muted">
                    <ArrowRightIcon />
                  </span>
                  {i < step ? (
                    <Chip tone={outTone} large>
                      {s.result}
                    </Chip>
                  ) : (
                    <span className="inline-block h-10 min-w-10 px-2 text-center font-mono text-xl leading-10 text-muted">··</span>
                  )}
                </li>
              ))}
            </ol>
          </Panel>

          {trace.prep.length > 0 && (
            <Panel title="Getting the message ready">
              <ul className="m-0 max-w-[72ch] list-none space-y-1.5 p-0 text-base leading-relaxed text-ink-2">
                {trace.prep.map((note, i) => (
                  <li key={i}>{note}</li>
                ))}
              </ul>
            </Panel>
          )}
        </div>
      </div>

      <StepNote>
        {current && rule
          ? `Pair ${step} of ${total}. ${rule.text}`
          : 'The message is split into pairs of letters. Press play, or step forward, to see which rule each pair follows in the key square.'}
      </StepNote>
    </div>
  );
}

/** The square read out row by row, for screen readers. */
function squareLabel(square: string): string {
  const rows = Array.from({ length: 5 }, (_, r) => square.slice(r * 5, r * 5 + 5).toUpperCase().split('').join(' '));
  return `The Playfair key square, row by row: ${rows.join(', ')}`;
}
