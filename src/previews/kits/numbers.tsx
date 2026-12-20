// The previews for the numbers topics. Each one is a miniature run of the topic's own steps:
//
//   sieve-of-eratosthenes  a grid of the numbers 1 to 24: multiples are crossed off, the primes stay
//   euclid-gcd             a 16 by 10 rectangle cut into ever smaller squares; the last squares are the gcd
//   fast-exponentiation    the exponent's bits read from the left, the exponent reached doubling, the result
//   number-bases           11 halved again and again, its remainders filling four bits, then one hex digit
//   twos-complement        5 + (-3) in four bits: -3 is made by flipping 3 and adding one, then the rows are added
//   binary-search-answer   the range that holds the square root of 20, halved until it is one wide

import { runBases } from '../../packs/numbers/bases';
import { runBisection, toNumber } from '../../packs/numbers/bisection';
import { runEuclid, type Rect, type Square } from '../../packs/numbers/euclid';
import { runPower, type PowerOp } from '../../packs/numbers/fastPower';
import { runSieve, type SieveCell } from '../../packs/numbers/sieve';
import { runTwos, type Bit } from '../../packs/numbers/twos';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, HEIGHT, Label, Line, PAD, WIDTH, slots, type Tone } from '../parts';

export const ids = ['sieve-of-eratosthenes', 'euclid-gcd', 'fast-exponentiation', 'number-bases', 'twos-complement', 'binary-search-answer'];

// ---------- The fixed inputs ----------

/** 24 numbers fill a grid six wide, where the multiples of 2 and of 3 fall in columns. */
export const SIEVE_LIMIT = 24;
/** Four divisions and five squares, and a gcd (2) that is not 1, so the last squares are big enough to see. */
export const EUCLID = { a: 16, b: 10 };
/** 13 is 1101 in binary: four bits, with both kinds of bit. The modulus keeps the result to two digits. */
export const POWER = { base: 3, exponent: 13, modulus: 100 };
/** 11 is 1011 in binary and B in hexadecimal: four bits, one hex digit that is a letter. */
export const BASES_VALUE = 11;
/** One number of each sign, in four bits. The answer, 2, fits. */
export const TWOS = { a: 5, b: -3, width: 4 as const };
/** The square root of 20 lies between 4 and 5, and the search tries both too high and too low. */
export const BISECT_N = 20;

// ---------- The frames ----------

interface SieveFrame {
  kind: 'sieve';
  /** The state of every number from 0 to the limit. */
  cells: SieveCell[];
  /** The number the loop is on, or 0. */
  p: number;
  crossedNow: number[];
}

interface EuclidFrame {
  kind: 'euclid';
  a: number;
  b: number;
  /** The squares cut so far. */
  squares: Square[];
  /** The squares from this one on were cut in this frame. */
  freshFrom: number;
  /** The part not cut yet. */
  rest: Rect;
  /** The division that cut the last, smallest squares. */
  lastDivision: number;
  done: boolean;
}

interface PowerFrame {
  kind: 'power';
  /** The exponent in binary, top bit first. */
  bits: string;
  /** The bit being read, or -1. */
  bit: number;
  op: PowerOp;
  result: number;
  /** The exponent reached so far. */
  reached: number;
  exponent: number;
}

interface BasesFrame {
  kind: 'bases';
  /** The number left to divide while dividing, and the whole value before and after. */
  shown: number;
  /** Rightmost bit first; null while not known. */
  bits: (0 | 1 | null)[];
  hex: (string | null)[];
  focusBit: number;
  focusGroup: number;
  done: boolean;
}

interface TwosFrame {
  kind: 'twos';
  /** Each row rightmost bit first; null while not known. */
  a: (Bit | null)[];
  b: (Bit | null)[];
  sum: (Bit | null)[];
  /** The row being written in bits, if any, and whether it has just been flipped or had one added. */
  writing: 'a' | 'b' | null;
  changed: boolean;
  /** The bit being added, or -1. */
  focus: number;
  overflow: boolean;
  done: boolean;
}

interface BisectFrame {
  kind: 'bisect';
  n: number;
  /** The right end of the number line. */
  top: number;
  low: number;
  high: number;
  /** The middle being tried, or null. */
  mid: number | null;
  /** True when the middle squared is not more than n. */
  fits: boolean;
  done: boolean;
}

export type NumbersFrame = SieveFrame | EuclidFrame | PowerFrame | BasesFrame | TwosFrame | BisectFrame;

function sieveFrames(): SieveFrame[] {
  // Grouped, as the page's faster pace does: one step crosses off all the multiples of one prime.
  const trace = runSieve(String(SIEVE_LIMIT), true);
  return sample(trace.steps.map((step) => ({ kind: 'sieve' as const, cells: step.cells, p: step.p, crossedNow: step.crossedNow })));
}

function euclidFrames(): EuclidFrame[] {
  const trace = runEuclid(String(EUCLID.a), String(EUCLID.b), 'gcd');
  const lastDivision = trace.divisions.length - 1;
  const base = { kind: 'euclid' as const, a: trace.a, b: trace.b, lastDivision };
  // The whole rectangle first, then only the steps that cut a square, then the answer. (The steps between
  // write a line of the table, which the picture does not show.)
  const frames: EuclidFrame[] = [{ ...base, squares: [], freshFrom: 0, rest: { x: 0, y: 0, w: trace.a, h: trace.b }, done: false }];
  let shown = 0;
  for (const step of trace.steps) {
    if (step.squaresShown === shown && !step.done) continue;
    shown = step.squaresShown;
    frames.push({ ...base, squares: trace.squares.slice(0, step.squaresShown), freshFrom: step.freshFrom, rest: step.rest, done: step.done });
  }
  return sample(frames);
}

function powerFrames(): PowerFrame[] {
  const trace = runPower(String(POWER.base), String(POWER.exponent), String(POWER.modulus));
  return sample(
    trace.steps.map((step) => ({
      kind: 'power' as const,
      bits: trace.bits,
      bit: step.bit,
      op: step.op,
      result: Number(step.result),
      reached: Number(step.reached),
      exponent: Number(trace.exponent),
    })),
  );
}

function basesFrames(): BasesFrame[] {
  const trace = runBases(String(BASES_VALUE), 'dec');
  return sample(
    trace.steps.map((step) => ({
      kind: 'bases' as const,
      // Line 3 is the division: the number shown is the quotient the next division starts from.
      shown: step.line === 3 ? trace.divisionRows[step.divisions - 1].q : trace.value,
      bits: step.bits,
      hex: step.hex,
      focusBit: step.focusBit,
      focusGroup: step.focusGroup,
      done: step.done,
    })),
  );
}

function twosFrames(): TwosFrame[] {
  const trace = runTwos(String(TWOS.a), String(TWOS.b), 'add', TWOS.width);
  const empty: null[] = new Array(trace.width).fill(null);
  const steps = trace.steps
    // Left out: the opening step, where nothing is written yet, and the overflow check, where the picture is
    // the same as in the step before. That leaves nine, so no step of the working is lost to sampling.
    .filter((step, i) => i > 0 && (step.overflow === null || step.done));
  return sample(
    steps.map((step) => {
      // While a number is being written in bits, its row shows the latest line of that working.
      const working = step.work ? step.work.rows[step.work.rows.length - 1].bits : null;
      return {
        kind: 'twos' as const,
        a: step.a ?? (step.work?.name === 'a' ? working : null) ?? empty,
        b: step.addend ?? (step.work?.name === 'b' ? working : null) ?? empty,
        sum: step.sum,
        writing: step.work ? step.work.name : null,
        changed: !!step.work && step.work.rows.length > 1,
        focus: step.focus,
        overflow: step.overflow === true,
        done: step.done,
      };
    }),
  );
}

function bisectFrames(): BisectFrame[] {
  // No decimal places: the whole-number search alone is the idea, and it fits the picture.
  const trace = runBisection(String(BISECT_N), '0');
  return sample(
    trace.steps.map((step) => ({
      kind: 'bisect' as const,
      n: trace.n,
      top: trace.n + 1,
      low: toNumber(step.low),
      high: toNumber(step.high),
      mid: step.probe ? toNumber(step.probe.mid) : null,
      fits: !!step.probe?.fits,
      done: step.done,
    })),
  );
}

const makers: Record<string, () => NumbersFrame[]> = {
  'sieve-of-eratosthenes': sieveFrames,
  'euclid-gcd': euclidFrames,
  'fast-exponentiation': powerFrames,
  'number-bases': basesFrames,
  'twos-complement': twosFrames,
  'binary-search-answer': bisectFrames,
};

function frames(id: string): NumbersFrame[] | undefined {
  return Object.hasOwn(makers, id) ? makers[id]() : undefined;
}

// ---------- The pictures ----------

const INNER_W = WIDTH - 2 * PAD;
const INNER_H = HEIGHT - 2 * PAD;

/** The numbers 1 to 24, six to a row. Green is prime, pink is being crossed off, dim is crossed off. */
function SievePicture({ frame }: { frame: SieveFrame }) {
  const COLUMNS = 6;
  const rows = Math.ceil((frame.cells.length - 1) / COLUMNS);
  const column = slots(COLUMNS);
  const height = (INNER_H - 2 * (rows - 1)) / rows;
  const toneOf = (n: number): Tone => {
    if (frame.crossedNow.includes(n)) return 'move';
    if (n === frame.p) return 'look';
    const cell = frame.cells[n];
    return cell === 'prime' ? 'done' : cell === 'open' ? 'idle' : 'faint';
  };
  return (
    <Canvas>
      {frame.cells.map(
        (cell, n) =>
          n > 0 && (
            // 1 is neither prime nor composite: its square is only a ghost.
            <Box key={n} x={column.x((n - 1) % COLUMNS)} y={PAD + Math.floor((n - 1) / COLUMNS) * (height + 2)} w={column.width} h={height} tone={toneOf(n)} opacity={cell === 'none' ? 0.4 : 1} />
          ),
      )}
    </Canvas>
  );
}

/** The rectangle in blue, and the squares cut from it. Pink is just cut; at the end the smallest squares, whose side is the gcd, turn green. */
function EuclidPicture({ frame }: { frame: EuclidFrame }) {
  const scale = Math.min(INNER_W / frame.a, INNER_H / frame.b);
  const left = (WIDTH - frame.a * scale) / 2;
  const top = (HEIGHT - frame.b * scale) / 2;
  // Half a unit of air on every side, so neighbouring squares do not touch.
  const place = (x: number, y: number, w: number, h: number) => ({ x: left + x * scale + 0.5, y: top + y * scale + 0.5, w: w * scale - 1, h: h * scale - 1 });
  const { rest } = frame;
  return (
    <Canvas>
      {rest.w > 0 && rest.h > 0 && <Box key="rest" {...place(rest.x, rest.y, rest.w, rest.h)} tone="plain" opacity={0.55} />}
      {frame.squares.map((square, i) => (
        <Box
          key={i}
          {...place(square.x, square.y, square.side, square.side)}
          tone={frame.done ? (square.division === frame.lastDivision ? 'done' : 'idle') : i >= frame.freshFrom ? 'move' : 'idle'}
        />
      ))}
    </Canvas>
  );
}

/** On top the exponent's bits, read from the left. The blue bar is the exponent reached: a square doubles it, a multiply adds one. Below, the result so far. */
function PowerPicture({ frame }: { frame: PowerFrame }) {
  const slot = slots(frame.bits.length);
  const finished = frame.op === 'done';
  const toneOf = (i: number): Tone => (finished || i < frame.bit ? 'done' : i === frame.bit ? (frame.op === 'multiply' ? 'move' : 'look') : 'idle');
  const reached = frame.exponent > 0 ? (INNER_W * frame.reached) / frame.exponent : 0;
  return (
    <Canvas>
      {[...frame.bits].map((bit, i) => (
        <Box key={i} x={slot.x(i)} y={PAD} w={slot.width} h={14} tone={toneOf(i)} text={bit} />
      ))}
      <Box key="track" x={PAD} y={25} w={INNER_W} h={5} tone="faint" />
      {reached > 0 && <Box key="reached" x={PAD} y={25} w={reached} h={5} tone="plain" />}
      <Box key="result" x={WIDTH / 2 - 16} y={35} w={32} h={15} tone={finished ? 'done' : 'cipher'} text={frame.result} size={9} />
    </Canvas>
  );
}

/** Top left the number, halved at every step. Each remainder lights one bit, from the right. Top right the hex digit the four bits make. */
function BasesPicture({ frame }: { frame: BasesFrame }) {
  const width = frame.bits.length;
  const slot = slots(width);
  const toneOf = (k: number): Tone => {
    if (frame.bits[k] === null) return 'faint';
    if (k === frame.focusBit || Math.floor(k / 4) === frame.focusGroup) return 'look';
    return 'done';
  };
  // The hex digits share the right half of the top row. (With this input there is one.)
  const hexSlot = slots(frame.hex.length, 2, WIDTH / 2 + 6);
  return (
    <Canvas>
      <Box key="number" x={PAD} y={PAD} w={28} h={14} tone="plain" text={frame.shown} />
      {frame.hex.map((digit, g) => (
        // Rightmost first in the data, so the last group is drawn on the left.
        <Box key={`hex${g}`} x={hexSlot.x(frame.hex.length - 1 - g)} y={PAD} w={hexSlot.width} h={14} tone={digit === null ? 'faint' : 'cipher'} text={digit ?? undefined} />
      ))}
      {frame.bits.map((bit, k) => (
        <Box key={k} x={slot.x(width - 1 - k)} y={30} w={slot.width} h={20} tone={toneOf(k)} text={bit ?? undefined} size={9} />
      ))}
    </Canvas>
  );
}

/** Three rows of four bits: a, b and their sum. A row turns pink when its bits are flipped or one is added; the column being added is yellow. */
function TwosPicture({ frame }: { frame: TwosFrame }) {
  const width = frame.sum.length;
  const slot = slots(width);
  const x = (k: number) => slot.x(width - 1 - k);
  const inputTone = (row: 'a' | 'b', bits: (Bit | null)[], k: number): Tone => {
    if (bits[k] === null) return 'faint';
    if (k === frame.focus) return 'look';
    return frame.writing === row && frame.changed ? 'move' : 'plain';
  };
  const sumTone = (k: number): Tone => {
    if (frame.sum[k] === null) return 'faint';
    if (frame.overflow) return 'danger';
    if (frame.done) return 'done';
    return k === frame.focus ? 'look' : 'cipher';
  };
  return (
    <Canvas>
      {frame.a.map((bit, k) => (
        <Box key={`a${k}`} x={x(k)} y={PAD} w={slot.width} h={12} tone={inputTone('a', frame.a, k)} text={bit ?? undefined} />
      ))}
      {frame.b.map((bit, k) => (
        <Box key={`b${k}`} x={x(k)} y={21} w={slot.width} h={12} tone={inputTone('b', frame.b, k)} text={bit ?? undefined} />
      ))}
      {/* The line a sum is written under. */}
      <Line from={[PAD, 35.5]} to={[WIDTH - PAD, 35.5]} />
      {frame.sum.map((bit, k) => (
        <Box key={`s${k}`} x={x(k)} y={38} w={slot.width} h={12} tone={sumTone(k)} text={bit ?? undefined} />
      ))}
    </Canvas>
  );
}

/** A number line from 0 to n + 1. The blue bar is the range that still holds the root; the dot is the middle being tried, green if its square fits and pink if it is too big. */
function BisectPicture({ frame }: { frame: BisectFrame }) {
  const x = (value: number) => PAD + (value / frame.top) * INNER_W;
  const from = x(frame.low);
  // Never thinner than three units, so the last range, one wide, can still be seen.
  const wide = Math.max(x(frame.high) - from, 3);
  return (
    <Canvas>
      <Label x={PAD} y={18} text={`√${frame.n}`} tone="plain" size={9} anchor="start" />
      <Label x={WIDTH - PAD} y={18} text={frame.done ? frame.low : ''} tone="done" size={9} anchor="end" opacity={frame.done ? 1 : 0} />
      <Line from={[PAD, 36]} to={[WIDTH - PAD, 36]} />
      <Box key="range" x={from} y={30} w={wide} h={12} tone={frame.done ? 'done' : 'plain'} opacity={0.85} />
      {frame.mid !== null && <Dot key="mid" x={x(frame.mid)} y={36} r={3.5} tone={frame.fits ? 'done' : 'move'} />}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as NumbersFrame;
  switch (one.kind) {
    case 'sieve':
      return <SievePicture frame={one} />;
    case 'euclid':
      return <EuclidPicture frame={one} />;
    case 'power':
      return <PowerPicture frame={one} />;
    case 'bases':
      return <BasesPicture frame={one} />;
    case 'twos':
      return <TwosPicture frame={one} />;
    case 'bisect':
      return <BisectPicture frame={one} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
