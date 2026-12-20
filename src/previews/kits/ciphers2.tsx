// The previews for the four ciphers that work on more than one letter at a time: Playfair, which looks pairs
// of letters up in a 5 by 5 square, and the three transposition ciphers, which keep the letters and only move
// them. Every frame is read from the cipher's own trace (the same `run` its page calls).

import { columnar } from '../../ciphers/columnar';
import { keyedTransposition } from '../../ciphers/keyedTransposition';
import { playfair } from '../../ciphers/playfair';
import { railFence } from '../../ciphers/railFence';
import type { Pos } from '../../ciphers/types';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Label, Line, PAD, WIDTH, slots } from '../parts';

export const ids = ['playfair', 'rail-fence', 'columnar', 'keyed-transposition'];

// ---------- The fixed inputs ----------

/**
 * Playfair: "castle" with the lecture's keyword. Its three pairs use the three rules in turn: "ca" is a
 * rectangle, "st" is in one row, "le" is in one column.
 */
export const PLAYFAIR = { text: 'castle', key: { keyword: 'monarchy' } };
/** Rail fence: six different letters on three rails, so the zigzag goes down, up and down again. */
export const RAIL_FENCE = { text: 'cipher', key: { rails: '3' } };
/** Columnar: the same six letters in a table of three columns, which makes two full rows. */
export const COLUMNAR = { text: 'cipher', key: { cols: '3' } };
/** Keyed transposition: five different letters and the lecture's key, so there is exactly one block. */
export const KEYED = { text: 'codes', key: { key: '3 1 4 5 2' } };

// ---------- Frames ----------

/** The key square, with the pair being encrypted and the two cells it turns into. */
export interface SquareFrame {
  kind: 'square';
  /** The cells of the two input letters, or none before the first pair. */
  inPos: Pos[];
  outPos: Pos[];
  input: string;
  result: string;
}

/** One letter of a message that is written into a grid and then read out in another order. */
export interface GridLetter {
  r: number;
  c: number;
  ch: string;
  written: boolean;
  /** Its place in the output once it has been read, or -1. */
  place: number;
}

export interface GridFrame {
  kind: 'grid';
  rows: number;
  cols: number;
  /** The cells that will hold a letter. */
  slots: { r: number; c: number }[];
  letters: GridLetter[];
}

/** One block whose letters move to new positions. */
export interface PermFrame {
  kind: 'perm';
  size: number;
  /** One entry for each input position. `to` is the output position once the letter has moved, or -1. */
  letters: { ch: string; to: number }[];
}

export type Ciphers2Frame = SquareFrame | GridFrame | PermFrame;

function squareFrames(): SquareFrame[] | undefined {
  const trace = playfair.run(PLAYFAIR.text, PLAYFAIR.key, 'encrypt');
  if (trace.view !== 'playfair') return undefined;
  return [
    { kind: 'square', inPos: [], outPos: [], input: '', result: '' },
    ...trace.steps.map((step): SquareFrame => ({ kind: 'square', inPos: step.inPos, outPos: step.outPos, input: step.input, result: step.result })),
  ];
}

function gridFrames(cipher: typeof railFence, input: { text: string; key: Record<string, string> }): GridFrame[] | undefined {
  const trace = cipher.run(input.text, input.key, 'encrypt');
  if (trace.view !== 'grid') return undefined;
  const { rows, cols } = trace;
  // The letters are numbered in the order they are written, and keep that number as they move.
  let letters: GridLetter[] = trace.steps
    .filter((step) => step.phase === 'write')
    .map((step) => ({ r: step.r, c: step.c, ch: step.ch, written: false, place: -1 }));
  const all: GridFrame[] = [{ kind: 'grid', rows, cols, slots: trace.slots, letters }];
  for (const step of trace.steps) {
    letters = letters.map((letter) => {
      if (letter.r !== step.r || letter.c !== step.c) return letter;
      if (step.phase === 'write') return { ...letter, written: true };
      return { ...letter, ch: step.ch, place: step.out.length - 1 };
    });
    all.push({ kind: 'grid', rows, cols, slots: trace.slots, letters });
  }
  return sample(all);
}

function permFrames(): PermFrame[] | undefined {
  const trace = keyedTransposition.run(KEYED.text, KEYED.key, 'encrypt');
  if (trace.view !== 'permutation') return undefined;
  const { size } = trace;
  let letters = [...trace.blocks[0].input].map((ch) => ({ ch, to: -1 }));
  const all: PermFrame[] = [{ kind: 'perm', size, letters }];
  for (const step of trace.steps.filter((one) => one.block === 0)) {
    letters = letters.map((letter, from) => (from === step.from ? { ch: step.ch, to: step.to } : letter));
    all.push({ kind: 'perm', size, letters });
  }
  return sample(all);
}

function frames(id: string): Ciphers2Frame[] | undefined {
  if (id === 'playfair') return squareFrames();
  if (id === 'rail-fence') return gridFrames(railFence, RAIL_FENCE);
  if (id === 'columnar') return gridFrames(columnar, COLUMNAR);
  if (id === 'keyed-transposition') return permFrames();
  return undefined;
}

// ---------- Pictures ----------

const CELL = 8;
const STEP = 9;

/**
 * Playfair: the 5 by 5 key square without its letters (25 would not fit). The pair's two cells are blue, the
 * two cells that replace them are orange, and the pair and its result are written at the side.
 */
function Square({ frame }: { frame: SquareFrame }) {
  const has = (list: Pos[], r: number, c: number) => list.some(([row, col]) => row === r && col === c);
  const side = (PAD + 5 * STEP + WIDTH - PAD) / 2;
  const shown = frame.input === '' ? 0 : 1;
  return (
    <Canvas>
      {Array.from({ length: 25 }, (_, i) => {
        const r = Math.floor(i / 5);
        const c = i % 5;
        const isIn = has(frame.inPos, r, c);
        const isOut = has(frame.outPos, r, c);
        const x = PAD + c * STEP;
        const y = PAD + r * STEP;
        return (
          <g key={i}>
            <Box x={x} y={y} w={CELL} h={CELL} tone={isIn ? 'plain' : isOut ? 'cipher' : 'idle'} />
            {/* In the row and column rules a cell can be both an input and an output: orange inside blue. */}
            <Box x={x + 2} y={y + 2} w={CELL - 4} h={CELL - 4} tone="cipher" opacity={isIn && isOut ? 1 : 0} />
          </g>
        );
      })}
      <Label x={side} y={20} text={frame.input} tone="plain" size={9} opacity={shown} />
      <Line from={[side, 25]} to={[side, 33]} opacity={shown} />
      <Label x={side} y={45} text={frame.result} tone="cipher" size={9} opacity={shown} />
    </Canvas>
  );
}

const ROW = 8;

/**
 * Rail fence and columnar: the letters appear in the grid in the order they are written (blue), then drop to
 * the bottom row in the order they are read (orange). The zigzag, or the table, stays visible as dim cells.
 */
function Grid({ frame }: { frame: GridFrame }) {
  const out = slots(frame.letters.length);
  const w = out.width;
  const left = PAD + (WIDTH - 2 * PAD - (frame.cols * w + (frame.cols - 1) * 2)) / 2;
  const top = PAD + (28 - (frame.rows * ROW + (frame.rows - 1))) / 2;
  const cell = (r: number, c: number) => ({ x: left + c * (w + 2), y: top + r * (ROW + 1) });
  const OUT = 42;
  return (
    <Canvas>
      {frame.slots.map((slot, i) => (
        <Box key={`cell${i}`} {...cell(slot.r, slot.c)} w={w} h={ROW} tone="faint" />
      ))}
      {frame.letters.map((_, i) => (
        <Box key={`out${i}`} x={out.x(i)} y={OUT} w={w} h={ROW} tone="faint" />
      ))}
      {frame.letters.map((letter, i) => (
        <Box
          key={`letter${i}`}
          w={w}
          h={ROW}
          size={7}
          text={letter.ch}
          tone={letter.place < 0 ? 'plain' : 'cipher'}
          opacity={letter.written ? 1 : 0}
          slide={letter.place < 0 ? cell(letter.r, letter.c) : { x: out.x(letter.place), y: OUT }}
        />
      ))}
    </Canvas>
  );
}

/**
 * Keyed transposition: one block on top (blue). Each letter slides down to the position the key gives it
 * (orange), and a line shows where it came from, so the crossing lines are the key.
 */
function Perm({ frame }: { frame: PermFrame }) {
  const place = slots(frame.size);
  const w = place.width;
  const H = 12;
  const TOP = PAD;
  const BOTTOM = 38;
  const middle = (i: number) => place.x(i) + w / 2;
  return (
    <Canvas>
      {frame.letters.map((_, i) => (
        <g key={`slot${i}`}>
          <Box x={place.x(i)} y={TOP} w={w} h={H} tone="faint" />
          <Box x={place.x(i)} y={BOTTOM} w={w} h={H} tone="faint" />
        </g>
      ))}
      {frame.letters.map((letter, from) => (
        <Line key={`line${from}`} from={[middle(from), TOP + H + 2]} to={[middle(Math.max(letter.to, 0)), BOTTOM - 2]} opacity={letter.to < 0 ? 0 : 1} />
      ))}
      {frame.letters.map((letter, from) => (
        <Box
          key={`letter${from}`}
          w={w}
          h={H}
          text={letter.ch}
          tone={letter.to < 0 ? 'plain' : 'cipher'}
          slide={letter.to < 0 ? { x: place.x(from), y: TOP } : { x: place.x(letter.to), y: BOTTOM }}
        />
      ))}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as Ciphers2Frame;
  if (one.kind === 'square') return <Square frame={one} />;
  if (one.kind === 'grid') return <Grid frame={one} />;
  return <Perm frame={one} />;
}

export const kit: PreviewKit = { frames, Picture };
