// The previews for the array pack: four more searches of a sorted array, and four techniques that answer a
// question about an array in one pass. Each one is a short run of the topic's own steps (the same function
// its page plays) on a small fixed input.
//
// The six topics drawn on the shared bars page are drawn as bars here too. A bar's colour is read from the
// step the same way the full page reads it (found, then moved, then compared, then finished). That rule is
// written out below and not imported, because the file that holds it also brings in the page's animation code.

import type { ArrayStep } from '../../dsa/types';
import { runKadane, type KadaneStep } from '../../packs/arrays/kadane';
import { show } from '../../packs/arrays/parse';
import { runPrefixSums, type PrefixStep } from '../../packs/arrays/prefixSums';
import { exponentialSearch, interpolationSearch, jumpSearch, ternarySearch } from '../../packs/arrays/searches';
import { slidingWindow, twoPointers } from '../../packs/arrays/windows';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, HEIGHT, Label, PAD, WIDTH, slots, stroke, type Tone } from '../parts';

export const ids = [
  'jump-search',
  'interpolation-search',
  'exponential-search',
  'ternary-search',
  'two-pointers',
  'sliding-window',
  'kadane',
  'prefix-sums',
];

// ---------- The fixed inputs ----------

/** Nine values in order: three blocks of three for jump search, and three thirds for ternary search. */
const NINE = [1, 2, 3, 4, 5, 6, 7, 8, 9];

/** What each bars topic runs on: the values, and its second number (a target, a target sum or a window size). */
export const INPUTS: Record<string, { values: number[]; second: number }> = {
  // 8 is in the last block, so two whole blocks are jumped over before the walk starts.
  'jump-search': { values: NINE, second: 8 },
  // The gaps grow, so the first guess lands short and the search has to guess again.
  'interpolation-search': { values: [1, 2, 4, 7, 11, 16, 22, 29], second: 16 },
  // 7 is far enough along for the bound to double three times (1, 2, 4, 8) before the binary search.
  'exponential-search': { values: NINE, second: 7 },
  // 6 is in the middle third, so both ends are dropped at once.
  'ternary-search': { values: NINE, second: 6 },
  // The pair that adds up to 13 is 4 and 9: the left pointer has to move twice and the right one once.
  'two-pointers': { values: [1, 2, 4, 5, 7, 8, 9, 10], second: 13 },
  // Windows of 3. The best one (3, 6, 5) is not the last, so the window slides past it and the answer goes back.
  'sliding-window': { values: [1, 3, 6, 5, 2, 4], second: 3 },
};

/** Kadane: the first run (2, −3) falls below zero and is dropped, and the best run (4, −1, 3) ends before the array does. */
export const KADANE_VALUES = [2, -3, 4, -1, 3, -2];

/** Prefix sums: four small values, so the table of five fits, and one question about the two in the middle. */
export const PREFIX_VALUES = [3, 1, 4, 2];
export const PREFIX_RANGE = { low: 1, high: 2 };

const onBars = [jumpSearch, interpolationSearch, exponentialSearch, ternarySearch, twoPointers, slidingWindow];

// ---------- Frames ----------

interface Bar {
  value: number;
  tone: Tone;
  /** Outside the part of the array still in play. */
  dim: boolean;
}

export interface BarsFrame {
  kind: 'bars';
  bars: Bar[];
  /** For a search: where the target was found. */
  found?: number;
  /** Sliding window only: the positions the window covers. */
  window?: [number, number];
}

export interface KadaneFrame {
  kind: 'kadane';
  bars: Bar[];
  /** The best run so far: its first and last position, and what it adds up to. */
  bestStart: number;
  bestEnd: number;
  best: number;
}

export interface PrefixFrame {
  kind: 'prefix';
  /** The array, and the colour of each value in this step. */
  values: { value: number; tone: Tone }[];
  /** The prefix table. A cell that is not filled in yet has no value. */
  table: { value?: number; tone: Tone }[];
  /** The answer to the question, once it has been worked out. */
  answer?: number;
  /** The positions the question asks about. */
  low: number;
  high: number;
}

export type ArraysFrame = BarsFrame | KadaneFrame | PrefixFrame;

/** The colour of one position in a step of the bars page. The most specific state wins, as on the page. */
function barTone(step: ArrayStep, position: number): Tone {
  if (step.found === position) return 'done';
  if (step.moved.includes(position)) return 'move';
  if (step.compare.includes(position)) return 'look';
  if (step.sorted.includes(position)) return 'done';
  return 'idle';
}

const barsFrame = (step: ArrayStep, withWindow: boolean): BarsFrame => ({
  kind: 'bars',
  bars: step.array.map((value, position) => ({
    value,
    tone: barTone(step, position),
    dim: !!step.range && (position < step.range[0] || position > step.range[1]) && !step.sorted.includes(position),
  })),
  found: step.found,
  window: withWindow ? step.range : undefined,
});

const within = (position: number, start: number, end: number) => position >= start && position <= end;

/** One step of Kadane's algorithm: the run that ends here, the run just dropped, and the best run so far. */
function kadaneFrame(values: number[], step: KadaneStep): KadaneFrame {
  const best = (position: number) => within(position, step.bestStart, step.bestEnd);
  const bars = values.map((value, position): Bar => {
    // At the end only the best run matters.
    if (step.kind === 'done') return { value, tone: best(position) ? 'done' : 'idle', dim: !best(position) };
    // The run has just become the best one.
    if (step.kind === 'best' && best(position)) return { value, tone: 'done', dim: false };
    if (step.dropped && within(position, step.dropped[0], step.dropped[1])) return { value, tone: 'move', dim: false };
    if (within(position, step.runStart, step.i)) return { value, tone: 'look', dim: false };
    if (best(position)) return { value, tone: 'done', dim: false };
    // Not reached yet (full strength), or passed and in no run (dim).
    return { value, tone: 'idle', dim: position < step.i };
  });
  return { kind: 'kadane', bars, bestStart: step.bestStart, bestEnd: step.bestEnd, best: step.best };
}

/** One step of prefix sums: the table filling in, then the one question answered from two of its cells. */
function prefixFrame(values: number[], prefix: number[], answer: { sum: number; upper: number; lower: number; low: number; high: number }, step: PrefixStep): PrefixFrame {
  const { low, high, upper, lower } = answer;
  const valueTone = (position: number): Tone => {
    // While building, the value being added to the running total.
    if (step.phase === 'build') return step.writing === position + 1 ? 'look' : 'plain';
    if (step.stage === 'ask') return within(position, low, high) ? 'look' : 'plain';
    // The upper cell counts everything from the start up to the end of the range.
    if (step.stage === 'whole') return position <= high ? 'look' : 'plain';
    // The part before the range is taken away, and the range is left.
    if (position < low) return 'move';
    return position <= high ? 'done' : 'plain';
  };
  const cellTone = (cell: number): Tone => {
    if (cell >= step.filled) return 'faint';
    if (step.phase === 'build') return step.writing === cell ? 'done' : 'idle';
    if (step.stage === 'whole') return cell === upper ? 'look' : 'idle';
    if (step.stage === 'answer') return cell === upper ? 'done' : cell === lower ? 'move' : 'idle';
    return 'idle';
  };
  return {
    kind: 'prefix',
    values: values.map((value, position) => ({ value, tone: valueTone(position) })),
    table: prefix.map((value, cell) => ({ value: cell < step.filled ? value : undefined, tone: cellTone(cell) })),
    answer: step.phase === 'query' && step.answered > (step.query ?? 0) ? answer.sum : undefined,
    low,
    high,
  };
}

/**
 * Leaves out a frame that would draw exactly like the one before it. Some steps differ only in their written
 * note (ternary search marks its two cut points, then says which part it keeps), and a picture that stands
 * still for a beat reads as a stall.
 */
function distinct<T>(all: T[]): T[] {
  const drawn = all.map((frame) => JSON.stringify(frame));
  return all.filter((_, i) => i === 0 || drawn[i] !== drawn[i - 1]);
}

function frames(id: string): ArraysFrame[] | undefined {
  if (id === 'kadane') {
    const trace = runKadane(KADANE_VALUES);
    return sample(distinct(trace.steps.map((step) => kadaneFrame(trace.values, step))));
  }
  if (id === 'prefix-sums') {
    const trace = runPrefixSums(PREFIX_VALUES, [PREFIX_RANGE]);
    return sample(distinct(trace.steps.map((step) => prefixFrame(trace.values, trace.prefix, trace.answers[0], step))));
  }
  const algorithm = onBars.find((one) => one.id === id);
  if (!algorithm) return undefined;
  // The first step already shows the whole array, and the last one the answer.
  const { values, second } = INPUTS[id];
  return sample(distinct(algorithm.run(values, second).map((step) => barsFrame(step, id === slidingWindow.id))));
}

// ---------- Drawing ----------

const FLOOR = HEIGHT - PAD;

/** Bars for the searches, two pointers and the sliding window: a taller bar is a larger value. */
function BarsPicture({ frame }: { frame: BarsFrame }) {
  // With a window drawn around some of the bars, the bars stand a little further in so the frame stays inside the padding.
  const inset = frame.window ? 2 : 0;
  const columns = slots(frame.bars.length, 2, PAD + inset, WIDTH - PAD - inset);
  // At least 1, so a row of zeros (or no bars at all) never divides by zero.
  const tallest = Math.max(1, ...frame.bars.map((bar) => bar.value));
  const room = HEIGHT - 2 * PAD - 2 * inset;
  const across = frame.window ? columns.x(frame.window[1]) + columns.width - columns.x(frame.window[0]) + 2.8 : 0;
  return (
    <Canvas>
      {frame.bars.map((bar, place) => {
        const height = 6 + (bar.value / tallest) * (room - 6);
        return <Box key={place} x={columns.x(place)} y={FLOOR - inset - height} w={columns.width} h={height} tone={bar.tone} opacity={bar.dim ? 0.3 : 1} />;
      })}
      {/* The window: one frame that slides along the array. */}
      {frame.window && (
        <rect
          y={PAD + 0.6}
          width={across}
          height={HEIGHT - 2 * PAD - 1.2}
          rx={2}
          fill="none"
          strokeWidth={1.2}
          className={`preview-move ${stroke.accent}`}
          style={{ transform: `translateX(${columns.x(frame.window[0]) - 1.4}px)` }}
        />
      )}
    </Canvas>
  );
}

/** Kadane: bars above and below a zero line, and on the right the best sum so far. */
function KadanePicture({ frame }: { frame: KadaneFrame }) {
  const right = WIDTH - PAD - 12;
  const columns = slots(frame.bars.length, 3, PAD, right);
  const up = Math.max(0, ...frame.bars.map((bar) => bar.value));
  const down = Math.max(0, ...frame.bars.map((bar) => -bar.value));
  const unit = (HEIGHT - 2 * PAD) / Math.max(1, up + down);
  const zero = PAD + up * unit;
  return (
    <Canvas>
      <line x1={PAD} y1={zero} x2={right} y2={zero} strokeWidth={0.8} className={stroke.idle} />
      {frame.bars.map((bar, place) => {
        const height = Math.abs(bar.value) * unit;
        return <Box key={place} x={columns.x(place)} y={bar.value < 0 ? zero : zero - height} w={columns.width} h={height} tone={bar.tone} opacity={bar.dim ? 0.3 : 1} />;
      })}
      <Label x={WIDTH - PAD} y={PAD + 8} anchor="end" size={9} tone="done" text={show(frame.best)} />
    </Canvas>
  );
}

const CELL_H = 12;

/** Prefix sums: the array on top, the table of running totals below (one cell longer), the answer between them. */
function PrefixPicture({ frame }: { frame: PrefixFrame }) {
  const columns = slots(frame.table.length, 2);
  const middle = (cell: number) => columns.x(cell) + columns.width / 2;
  return (
    <Canvas>
      {/* Value i stands over table cell i + 1, the cell it is added into. */}
      {frame.values.map((cell, position) => (
        <Box key={position} x={columns.x(position + 1)} y={PAD} w={columns.width} h={CELL_H} size={7} tone={cell.tone} text={cell.value} />
      ))}
      {frame.table.map((cell, i) => (
        <Box key={i} x={columns.x(i)} y={FLOOR - CELL_H} w={columns.width} h={CELL_H} size={7} tone={cell.tone} text={cell.value} />
      ))}
      <Label
        x={(middle(frame.low + 1) + middle(frame.high + 1)) / 2}
        y={HEIGHT / 2 + 3}
        tone="done"
        text={frame.answer ?? ''}
        opacity={frame.answer === undefined ? 0 : 1}
      />
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const step = frame as ArraysFrame;
  switch (step.kind) {
    case 'kadane':
      return <KadanePicture frame={step} />;
    case 'prefix':
      return <PrefixPicture frame={step} />;
    default:
      return <BarsPicture frame={step} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
