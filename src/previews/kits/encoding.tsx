// The previews for the encoding pack: Base64, steganography, the parity bit, the cyclic redundancy check and
// the Hamming code. Each one is a short run of the topic's own steps (src/packs/encoding) on a small input,
// drawn as a handful of boxes.

import { encodeTrace } from '../../packs/encoding/base64';
import { runParity } from '../../packs/encoding/checks';
import { runCrc } from '../../packs/encoding/crc';
import { PARITY_POSITIONS, covers, runHamming, syndromeOf } from '../../packs/encoding/hamming';
import { readByte, runStego } from '../../packs/encoding/stego';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, HEIGHT, PAD, slots, type Tone } from '../parts';

export const ids = ['base64', 'steganography', 'check-digits', 'crc', 'hamming-code'];

// ---------- Base64: three bytes become four characters ----------

/** Exactly three bytes, so there is one full group and no padding to explain. It is the textbook example. */
export const B64_TEXT = 'Man';

export interface Base64Frame {
  kind: 'base64';
  /** The input bytes as letters. */
  bytes: string[];
  /** The 24 bits of the group. */
  bits: number[];
  /** Whether the bytes have been written out as bits yet. */
  taken: boolean;
  /** The four characters of the group. */
  chars: string[];
  /** How many of them have been written. */
  shown: number;
  /** The group of six bits being looked up, or -1. */
  slot: number;
}

function base64Frames(): Base64Frame[] | undefined {
  const result = encodeTrace(B64_TEXT);
  if (!result.ok) return undefined;
  const { trace } = result;
  const group = trace.groups[0];
  const still = { kind: 'base64' as const, bytes: trace.bytes.map((byte) => String.fromCharCode(byte)), bits: group.bits, chars: group.chars };
  return sample([
    { ...still, taken: false, shown: 0, slot: -1 },
    ...trace.steps.map((step) => ({ ...still, taken: true, shown: step.produced, slot: step.kind === 'lookup' ? step.slot : -1 })),
  ]);
}

/** Three blue bytes on top, their 24 bits in the middle (in sixes), and the four orange characters filling in below. */
function Base64Picture({ frame }: { frame: Base64Frame }) {
  const top = slots(frame.bytes.length);
  const bottom = slots(frame.chars.length);
  // The bits stand in four groups of six, each group right above the character it becomes. Six bits with five
  // small gaps fill the width of one character box, which leaves each bit a little over 2 units wide.
  const bitGap = 0.5;
  const bitWidth = (bottom.width - 5 * bitGap) / 6;
  const bitX = (i: number) => bottom.x(Math.floor(i / 6)) + (i % 6) * (bitWidth + bitGap);
  return (
    <Canvas>
      {frame.bytes.map((byte, i) => (
        <Box key={`byte${i}`} x={top.x(i)} y={PAD} w={top.width} h={12} tone="plain" text={byte} />
      ))}
      {frame.bits.map((bit, i) => {
        const six = Math.floor(i / 6);
        const tone: Tone = !frame.taken ? 'faint' : six === frame.slot ? 'look' : six < frame.shown ? 'cipher' : 'plain';
        return <Box key={`bit${i}`} x={bitX(i)} y={24} w={bitWidth} h={8} tone={tone} opacity={!frame.taken || bit === 1 ? 1 : 0.35} />;
      })}
      {frame.chars.map((char, i) =>
        i < frame.shown ? (
          <Box key={`char${i}`} x={bottom.x(i)} y={HEIGHT - PAD - 12} w={bottom.width} h={12} tone={i === frame.slot ? 'look' : 'cipher'} text={char} />
        ) : (
          <Box key={`char${i}`} x={bottom.x(i)} y={HEIGHT - PAD - 12} w={bottom.width} h={12} tone="faint" />
        ),
      )}
    </Canvas>
  );
}

// ---------- Steganography: message bits go into the lowest bits of a picture ----------

/** Two letters: with the length in front that is three bytes, so three rows of eight colour values. */
export const STEGO_MESSAGE = 'Hi';
export const STEGO_PICTURE = 'sunset';

export interface StegoFrame {
  kind: 'stego';
  /** What is hidden, one per row: the length, then the letters. */
  hidden: string[];
  /** The lowest bit of each colour value, and what writing did to the value. */
  cells: { bit: number; state: 'cover' | 'changed' | 'same' }[];
  /** The row being read back, or -1. */
  reading: number;
  /** What the reader has got back so far, one per row. */
  out: string[];
}

function stegoFrames(): StegoFrame[] | undefined {
  const result = runStego(STEGO_MESSAGE, STEGO_PICTURE);
  if (!result.ok) return undefined;
  const { trace } = result;
  const name = (byte: number, row: number) => (row === 0 ? String(byte) : String.fromCharCode(byte));
  // A write step for each bit would be 24 frames, so the picture keeps the one that finishes each byte.
  const steps = trace.steps.filter((step) => (step.kind === 'write' ? step.written % 8 === 0 : step.kind !== 'written'));
  return sample(
    steps.map((step) => ({
      kind: 'stego' as const,
      hidden: trace.bytes.map(name),
      cells: trace.bits.map((_, i) =>
        i >= step.written
          ? { bit: trace.cover[i] & 1, state: 'cover' as const }
          : { bit: trace.stego[i] & 1, state: trace.stego[i] === trace.cover[i] ? ('same' as const) : ('changed' as const) },
      ),
      reading: step.kind === 'length' || step.kind === 'read' ? step.at / 8 : -1,
      out: Array.from({ length: step.read }, (_, row) => name(readByte(trace.stego, 8 * row), row)),
    })),
  );
}

/**
 * Each row is one hidden byte (left), the eight colour values that carry it (middle, bright for a lowest bit
 * of 1, pink where the value had to change) and what the reader gets back from them (right).
 */
function StegoPicture({ frame }: { frame: StegoFrame }) {
  const side = 10;
  const middle = slots(8, 1, PAD + side + 2, 80 - PAD - side - 2);
  const rowY = (row: number) => PAD + row * 16;
  return (
    <Canvas>
      {frame.hidden.map((text, row) => (
        <Box key={`in${row}`} x={PAD} y={rowY(row)} w={side} h={12} tone="plain" text={text} />
      ))}
      {frame.cells.map((cell, i) => {
        const row = Math.floor(i / 8);
        const tone: Tone = row === frame.reading ? 'look' : row < frame.out.length ? 'done' : cell.state === 'cover' ? 'idle' : cell.state === 'changed' ? 'move' : 'plain';
        return <Box key={`cell${i}`} x={middle.x(i % 8)} y={rowY(row)} w={middle.width} h={12} tone={tone} opacity={cell.bit === 1 ? 1 : 0.4} />;
      })}
      {frame.hidden.map((_, row) =>
        row < frame.out.length ? (
          <Box key={`out${row}`} x={80 - PAD - side} y={rowY(row)} w={side} h={12} tone={row === frame.reading ? 'look' : 'done'} text={frame.out[row]} />
        ) : (
          <Box key={`out${row}`} x={80 - PAD - side} y={rowY(row)} w={side} h={12} tone="faint" />
        ),
      )}
    </Canvas>
  );
}

// ---------- Parity: one extra bit makes the number of 1s even ----------

/** The page's own opening example: the letter K, even parity, and noise that flips the third bit. */
export const PARITY_BYTE = 'K';
export const PARITY_FLIPS = [2];

export interface ParityFrame {
  kind: 'parity';
  /** Eight data bits and the parity bit, as they stand on this side of the line. */
  bits: number[];
  /** Whether the parity bit has been worked out yet. */
  hasParity: boolean;
  /** The bit being looked at, or -1. */
  at: number;
  /** Bits up to and including this one have been counted. -1 for none. */
  counted: number;
  /** The bits the line flipped. Empty until the bits have crossed. */
  flips: number[];
  verdict?: 'refused' | 'accepted';
}

function parityFrames(): ParityFrame[] | undefined {
  const result = runParity(PARITY_BYTE, 'even', PARITY_FLIPS);
  if (!result.ok) return undefined;
  const { trace } = result;
  const frames: ParityFrame[] = [{ kind: 'parity', bits: trace.sent, hasParity: false, at: -1, counted: -1, flips: [] }];
  for (const step of trace.steps) {
    // Counting bit by bit is 17 steps, so only the middle and the end of each count are kept.
    if (step.kind === 'count' && step.index !== 3 && step.index !== 7) continue;
    if (step.kind === 'check' && step.index !== 4 && step.index !== 8) continue;
    const arrived = step.kind === 'transit' || step.kind === 'check' || step.kind === 'verdict';
    frames.push({
      kind: 'parity',
      bits: arrived ? trace.received : trace.sent,
      hasParity: step.kind !== 'count',
      at: step.index,
      counted: step.kind === 'transit' ? -1 : step.kind === 'verdict' ? 8 : step.index,
      flips: arrived ? trace.flips : [],
      verdict: step.kind !== 'verdict' ? undefined : trace.detected ? 'refused' : 'accepted',
    });
  }
  return sample(frames);
}

/**
 * Nine bits in a row, the last one the parity bit. A dot appears under every 1 that has been counted. After
 * the line flips a bit (red) the receiver counts again, and an odd number of dots turns red.
 */
function ParityPicture({ frame }: { frame: ParityFrame }) {
  const row = slots(frame.bits.length, 1.5);
  const dots: Tone = frame.verdict === 'refused' ? 'danger' : frame.verdict === 'accepted' ? 'done' : 'look';
  return (
    <Canvas>
      {frame.bits.map((bit, i) => {
        const empty = i === 8 && !frame.hasParity;
        const tone: Tone = empty ? 'faint' : i === frame.at ? 'look' : frame.flips.includes(i) ? 'danger' : i === 8 ? 'key' : 'plain';
        return empty ? (
          <Box key={i} x={row.x(i)} y={12} w={row.width} h={14} tone={tone} />
        ) : (
          <Box key={i} x={row.x(i)} y={12} w={row.width} h={14} tone={tone} text={bit} size={7} />
        );
      })}
      {frame.bits.map((bit, i) => (
        <Dot key={`dot${i}`} x={row.x(i) + row.width / 2} y={38} r={2.4} tone={dots} opacity={bit === 1 && i <= frame.counted ? 1 : 0} />
      ))}
    </Canvas>
  );
}

// ---------- CRC: the generator slides along the bits, and what is left is the check value ----------

/** Four message bits and the four-bit generator 1011: seven boxes, two XORs, and one flipped bit that is caught. */
export const CRC_MESSAGE = '1001';
export const CRC_GENERATOR = 'crc3';
export const CRC_FLIPS = [2];

export interface CrcFrame {
  kind: 'crc';
  /** The working bits after this step. */
  bits: number[];
  tones: Tone[];
  /** The generator's bits. */
  generator: number[];
  /** Where the generator's first bit sits. */
  at: number;
  /** Whether the generator is in play in this step. */
  dividing: boolean;
}

function crcFrames(): CrcFrame[] | undefined {
  const result = runCrc(CRC_MESSAGE, CRC_GENERATOR, CRC_FLIPS);
  if (!result.ok) return undefined;
  const { trace } = result;
  const n = trace.message.length;
  let at = 0;
  // Where the leading bit is 0 the generator only slides on and nothing changes, so those steps are left out.
  const steps = trace.steps.filter((step) => step.kind !== 'skip');
  return sample(
    steps.map((step) => {
      if (step.at >= 0) at = step.at;
      const tones = step.after.map((_, i): Tone => {
        const check = i >= n;
        switch (step.kind) {
          case 'xor':
            return i >= step.at && i <= step.at + trace.r ? 'look' : 'idle';
          case 'start':
            return check ? 'faint' : 'plain';
          case 'remainder':
            return check ? 'cipher' : 'faint';
          case 'transit':
            return trace.flips.includes(i) ? 'danger' : check ? 'cipher' : 'plain';
          case 'verdict':
            return !check ? 'faint' : trace.detected ? 'danger' : 'done';
          default:
            return check ? 'cipher' : 'plain';
        }
      });
      return { kind: 'crc' as const, bits: step.after, tones, generator: trace.generator.bits, at, dividing: step.kind === 'xor' };
    }),
  );
}

/**
 * The bits on top and the green generator under them. The generator slides to each leading 1 and XORs it
 * away. What is left at the right end is the check value (orange), or red when the receiver's division shows damage.
 */
function CrcPicture({ frame }: { frame: CrcFrame }) {
  const row = slots(frame.bits.length);
  return (
    <Canvas>
      {frame.bits.map((bit, i) => (
        <Box key={i} x={row.x(i)} y={8} w={row.width} h={14} tone={frame.tones[i]} text={bit} />
      ))}
      {frame.generator.map((bit, j) => (
        <Box key={`g${j}`} w={row.width} h={14} tone="key" text={bit} slide={{ x: row.x(frame.at + j), y: 30 }} opacity={frame.dividing ? 1 : 0.25} />
      ))}
    </Canvas>
  );
}

// ---------- Hamming code: three overlapping groups point at the flipped bit ----------

/** The page's own opening example: data 1011, and noise that flips position 5. */
export const HAMMING_DATA = '1011';
export const HAMMING_FLIPS = [5];

export interface HammingFrame {
  kind: 'hamming';
  /** Positions 1 to 7. -1 where nothing has been written yet. */
  bits: number[];
  tones: Tone[];
  /** The three parity groups (p1, p2, p4). */
  groups: Tone[];
}

function hammingFrames(): HammingFrame[] | undefined {
  const result = runHamming(HAMMING_DATA, HAMMING_FLIPS, false);
  if (!result.ok) return undefined;
  const { trace } = result;
  const isParity = (position: number) => (PARITY_POSITIONS as readonly number[]).includes(position);
  const role = (position: number): Tone => (isParity(position) ? 'key' : 'plain');
  const positions = [1, 2, 3, 4, 5, 6, 7];
  const frames: HammingFrame[] = [];
  let placed = -1; // the last parity group whose bit has been worked out
  for (const step of trace.steps) {
    // Reading the syndrome and the closing verdict change nothing in the picture.
    if (step.kind === 'syndrome' || step.kind === 'verdict') continue;
    if (step.kind === 'place' || step.kind === 'parity') {
      if (step.kind === 'parity') placed = step.circle;
      const done = placed;
      frames.push({
        kind: 'hamming',
        bits: positions.map((p) => (isParity(p) && PARITY_POSITIONS.indexOf(p as 1 | 2 | 4) > done ? -1 : trace.sent[p])),
        tones: positions.map((p) => (isParity(p) && PARITY_POSITIONS.indexOf(p as 1 | 2 | 4) > done ? 'faint' : role(p))),
        groups: PARITY_POSITIONS.map((_, k): Tone => (step.kind === 'parity' && k === step.circle ? 'look' : k <= done ? 'key' : 'idle')),
      });
    } else if (step.kind === 'correct') {
      const left = syndromeOf(trace.corrected);
      frames.push({
        kind: 'hamming',
        bits: positions.map((p) => trace.corrected[p]),
        tones: positions.map((p) => (p === trace.fixed ? 'done' : role(p))),
        groups: PARITY_POSITIONS.map((p): Tone => ((left & p) !== 0 ? 'danger' : 'done')),
      });
    } else {
      frames.push({
        kind: 'hamming',
        bits: positions.map((p) => trace.received[p]),
        tones: positions.map((p) => (trace.flips.includes(p) ? 'danger' : role(p))),
        groups: step.syndromeBits.map((bit): Tone => (bit < 0 ? 'idle' : bit === 1 ? 'danger' : 'done')),
      });
    }
  }
  return sample(frames);
}

/**
 * Seven bits on top: data in blue, parity bits in green. Under them, one row for each parity group, with a
 * mark under every position the group covers. After a bit flips (red), the groups that hold it fail (red),
 * and together they name the position that is put right (green).
 */
function HammingPicture({ frame }: { frame: HammingFrame }) {
  const row = slots(frame.bits.length);
  return (
    <Canvas>
      {frame.bits.map((bit, i) =>
        bit < 0 ? <Box key={i} x={row.x(i)} y={PAD} w={row.width} h={14} tone={frame.tones[i]} /> : <Box key={i} x={row.x(i)} y={PAD} w={row.width} h={14} tone={frame.tones[i]} text={bit} />,
      )}
      {PARITY_POSITIONS.map((p, k) =>
        covers(p).map((position) => <Box key={`${p}-${position}`} x={row.x(position - 1) + 1} y={26 + k * 8} w={row.width - 2} h={5} tone={frame.groups[k]} />),
      )}
    </Canvas>
  );
}

// ---------- The kit ----------

export type EncodingFrame = Base64Frame | StegoFrame | ParityFrame | CrcFrame | HammingFrame;

function frames(id: string): EncodingFrame[] | undefined {
  switch (id) {
    case 'base64':
      return base64Frames();
    case 'steganography':
      return stegoFrames();
    case 'check-digits':
      return parityFrames();
    case 'crc':
      return crcFrames();
    case 'hamming-code':
      return hammingFrames();
    default:
      return undefined;
  }
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as EncodingFrame;
  switch (one.kind) {
    case 'base64':
      return <Base64Picture frame={one} />;
    case 'stego':
      return <StegoPicture frame={one} />;
    case 'parity':
      return <ParityPicture frame={one} />;
    case 'crc':
      return <CrcPicture frame={one} />;
    case 'hamming':
      return <HammingPicture frame={one} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
