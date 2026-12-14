// The view for the keyed transposition cipher. The current block is drawn as
// two rows of boxes with a line from each input position to where it lands.

import type { ReactNode } from 'react';
import type { Mode, PermutationTrace } from '../../ciphers/types';
import { Stage } from '../../structures/parts';
import { GlideBand } from '../GlideBand';
import { ArrowRightIcon } from '../Icons';
import { Chip, Panel, StepNote, cx, inputName, inputTone, outputName, outputTone, softTone, type Tone } from '../ui';

// The lines are drawn in a box this many units wide for each position, and
// stretched to the width of the two rows of boxes.
const UNIT = 100;
const LINES_HEIGHT = 100;

/** Horizontal centre of the box at position j, in the units of the drawing. */
const centre = (j: number) => (j + 0.5) * UNIT;

export function PermutationView({ trace, step, mode }: { trace: PermutationTrace; step: number; mode: Mode }) {
  const current = step > 0 ? trace.steps[step - 1] : undefined;
  const inTone = inputTone(mode);
  const outTone = outputTone(mode);

  const blockIndex = current?.block ?? 0;
  const block = trace.blocks[blockIndex];
  // How many output positions of the current block are filled in.
  const filled = current ? current.to + 1 : 0;
  const activeKey = mode === 'encrypt' ? 'encrypt' : 'decrypt';
  const columns = { gridTemplateColumns: `repeat(${trace.size}, minmax(0, 1fr))` };

  return (
    <div className="flex min-w-0 flex-col gap-4">
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] xl:items-start">
        {block && (
          <Stage>
            <div className="scroll-thin overflow-x-auto p-1">
              {/* Each box is between 3rem and 6.5rem wide: big when there is room, scrolling when the key is long. */}
              <div
                className="mx-auto w-full font-mono"
                style={{ minWidth: `${trace.size * 3}rem`, maxWidth: `${trace.size * 6.5}rem` }}
              >
                <RowLabel>
                  {inputName(mode)} block {blockIndex + 1} of {trace.blocks.length}
                </RowLabel>
                <div className="grid" style={columns}>
                  {block.input.split('').map((ch, j) => (
                    <Box key={j} position={j + 1} tone={inTone} highlighted={current?.from === j}>
                      {ch}
                    </Box>
                  ))}
                </div>

                <svg
                  viewBox={`0 0 ${trace.size * UNIT} ${LINES_HEIGHT}`}
                  preserveAspectRatio="none"
                  className="block h-24 w-full"
                  role="img"
                  aria-label={`Lines from each input position to the output position it moves to: ${trace.perm
                    .map((from, to) => `${from + 1} to ${to + 1}`)
                    .join(', ')}`}
                >
                  {trace.perm.map((from, to) => {
                    const isCurrent = current?.to === to;
                    return (
                      <line
                        key={to}
                        x1={centre(from)}
                        y1={3}
                        x2={centre(to)}
                        y2={LINES_HEIGHT - 3}
                        stroke={isCurrent ? 'var(--compare)' : to < filled ? 'var(--muted)' : 'var(--line-strong)'}
                        strokeWidth={isCurrent ? 3.5 : 2}
                        strokeLinecap="round"
                        // Keeps the lines the same thickness however far the drawing is stretched.
                        vectorEffect="non-scaling-stroke"
                      />
                    );
                  })}
                </svg>

                <div className="grid" style={columns}>
                  {trace.perm.map((from, to) => (
                    <Box key={to} position={to + 1} tone={outTone} highlighted={current?.to === to} empty={to >= filled} below>
                      {to < filled ? block.output[to] : ''}
                      <span className="sr-only">from position {from + 1}</span>
                    </Box>
                  ))}
                </div>
                <RowLabel>{outputName(mode)} block</RowLabel>
              </div>
            </div>
          </Stage>
        )}

        <div className="flex min-w-0 flex-col gap-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <KeyCard title="Encryption key" values={trace.encKey} active={activeKey === 'encrypt'} />
            <KeyCard title="Decryption key (the inverse)" values={trace.decKey} active={activeKey === 'decrypt'} />
          </div>

          {/* Every block in the message */}
          <Panel title="All the blocks" hint={current ? `Block ${blockIndex + 1} of ${trace.blocks.length}` : undefined}>
            <ol className="relative isolate m-0 flex list-none flex-wrap gap-2 p-0">
              {/* Marks the block being worked on, and glides from block to block. */}
              <GlideBand as="li" watch={`${current ? blockIndex : -1}:${trace.blocks.length}`} className="rounded-lg border border-compare bg-compare/20" />
              {trace.blocks.map((b, i) => (
                <li
                  key={i}
                  data-now={i === blockIndex && current ? '' : undefined}
                  // The current block's own border goes clear, so the band's yellow one shows in its place.
                  className={cx('flex items-center gap-2 rounded-lg border px-2 py-1.5 transition-colors', i === blockIndex && current ? 'border-transparent' : 'border-line')}
                >
                  <Chip tone={inTone} large>
                    {b.input}
                  </Chip>
                  <span className="text-muted">
                    <ArrowRightIcon />
                  </span>
                  {current && i < blockIndex ? (
                    <Chip tone={outTone} large>
                      {b.output}
                    </Chip>
                  ) : current && i === blockIndex ? (
                    <Chip tone={outTone} large>
                      {b.output.slice(0, filled).padEnd(trace.size, '·')}
                    </Chip>
                  ) : (
                    <span className="inline-block h-10 px-2 font-mono text-xl leading-10 text-muted">{'·'.repeat(trace.size)}</span>
                  )}
                </li>
              ))}
            </ol>
          </Panel>

          {trace.padding > 0 && (
            <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
              {trace.padding === 1 ? 'One bogus letter z was' : `${trace.padding} bogus letters z were`} added to fill the
              last block.
            </p>
          )}
        </div>
      </div>

      <StepNote>
        {current
          ? `Position ${current.to + 1} of the output takes the letter from position ${current.from + 1} of the input.`
          : 'Press play, or step forward, to move the letters one at a time.'}
      </StepNote>
    </div>
  );
}

function KeyCard({ title, values, active }: { title: string; values: number[]; active: boolean }) {
  return (
    // The outline marks the key this direction uses.
    <div className={cx('min-w-0 rounded-lg', active && 'ring-2 ring-accent')}>
      <Panel title={title} hint={active ? 'In use' : undefined}>
        <div className="flex flex-wrap gap-1.5">
          {values.map((value, i) => (
            <Chip key={i} tone="key" large>
              {value}
            </Chip>
          ))}
        </div>
      </Panel>
    </div>
  );
}

function RowLabel({ children }: { children: ReactNode }) {
  return <div className="py-2 text-center font-sans text-sm text-ink-2">{children}</div>;
}

function Box({
  children,
  position,
  tone,
  highlighted,
  empty,
  below,
}: {
  children: ReactNode;
  position: number;
  tone: Tone;
  highlighted: boolean;
  empty?: boolean;
  /** Put the position number under the box instead of above it. */
  below?: boolean;
}) {
  const number = <span className="block text-center text-sm leading-6 text-muted tabular-nums">{position}</span>;
  return (
    // The padding is the space between the boxes, so every box is centred on its share of the width.
    <div className="px-1.5">
      {!below && number}
      <div
        className={cx(
          'flex aspect-square items-center justify-center rounded-md border text-xl transition-all duration-200 sm:text-3xl',
          empty ? 'border-dashed border-line-strong bg-raised' : cx(softTone[tone], 'font-bold text-ink'),
          highlighted && 'ring-2 ring-compare',
        )}
      >
        {children}
      </div>
      {below && number}
    </div>
  );
}
