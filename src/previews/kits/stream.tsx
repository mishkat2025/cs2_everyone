// The previews for the stream ciphers. Each one is a miniature run of the page's own recorded steps.
//
//   one-time-pad  the eight bits of one letter, the eight pad bits under them, and the XOR appearing bit by bit
//   lfsr          three bits shifting through a register; the bit that falls out joins the keystream below
//   rc4           the list 0 to 7 being swapped about by the key, then one value picked as keystream
//   chacha20      the 4 by 4 grid of words, stirred a column at a time, then a diagonal, then all of it

import { bitsOf, glyph, hex2 } from '../../packs/stream/bytes';
import { ORIGIN, runChacha, type Origin } from '../../packs/stream/chacha';
import { BEST_TAPS, runLfsr } from '../../packs/stream/lfsr';
import { runOtp } from '../../packs/stream/otp';
import { runRc4, type Rc4Step } from '../../packs/stream/rc4';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Label, Line, slots, stroke, type Tone } from '../parts';

export const ids = ['one-time-pad', 'lfsr', 'rc4', 'chacha20'];

// ---------- One-time pad ----------

/** The first letter and the first pad byte of the page's own example: one letter is eight bits, one per frame. */
export const OTP_MESSAGE = 'H';
export const OTP_PAD = 'a7';

export interface OtpFrame {
  kind: 'otp';
  /** The letter, as the page would write it. */
  letter: string;
  message: number[];
  pad: number[];
  cipher: number[];
  /** How many ciphertext bits have been written. */
  shown: number;
  /** The bit being XORed, or -1 before the first. */
  at: number;
}

function otpFrames(): OtpFrame[] | undefined {
  const { trace } = runOtp(OTP_MESSAGE, OTP_PAD);
  if (!trace) return undefined;
  const base = {
    kind: 'otp' as const,
    letter: glyph(trace.message[0]),
    message: bitsOf(trace.message[0]),
    pad: bitsOf(trace.pad[0]),
    cipher: bitsOf(trace.cipher[0]),
  };
  const bits = trace.steps.filter((step) => step.kind === 'bit' && step.byte === 0);
  return [{ ...base, shown: 0, at: -1 }, ...bits.map((step) => ({ ...base, shown: step.bit + 1, at: step.bit }))];
}

/** A 1 is a solid box and a 0 a dim one, so the three rows can be compared without reading digits. */
const bitOpacity = (bit: number) => (bit ? 1 : 0.3);

function OtpPicture({ frame }: { frame: OtpFrame }) {
  const column = slots(8, 1.5, 17);
  // The pad row has no character in front of it: its XOR sign is drawn below, so it does not depend on a font.
  const rows: { y: number; tone: Tone; bits: number[]; sign?: string }[] = [
    { y: 8, tone: 'plain', bits: frame.message, sign: frame.letter },
    { y: 22, tone: 'key', bits: frame.pad },
    { y: 36, tone: 'cipher', bits: frame.cipher, sign: '=' },
  ];
  return (
    <Canvas>
      {/* The column being XORed. It slides from bit to bit. */}
      <Box w={column.width + 1.5} h={43} tone="look" opacity={frame.at < 0 ? 0 : 0.3} slide={{ x: column.x(Math.max(frame.at, 0)) - 0.75, y: 6 }} />
      {rows.map((row, r) => (
        <g key={r}>
          {row.sign !== undefined && <Label x={10.5} y={row.y + 8.5} text={row.sign} tone={row.tone} />}
          {row.bits.map((bit, i) => (
            <Box key={i} x={column.x(i)} y={row.y} w={column.width} h={11} tone={row.tone} opacity={r === 2 && i >= frame.shown ? 0 : bitOpacity(bit)} />
          ))}
        </g>
      ))}
      {/* The XOR sign in front of the pad: a circle with a plus through it. */}
      <circle cx={10.5} cy={27.5} r={3.4} fill="none" strokeWidth={1.2} className={stroke.key} />
      <Line from={[7.1, 27.5]} to={[13.9, 27.5]} tone="key" />
      <Line from={[10.5, 24.1]} to={[10.5, 30.9]} tone="key" />
    </Canvas>
  );
}

// ---------- Linear feedback shift register ----------

/** Three boxes with the taps that give the longest run: seven clocks and the register is back where it began. */
export const LFSR_SIZE = 3;
export const LFSR_SEED = '101';
export const LFSR_MESSAGE = 'A';

export interface LfsrFrame {
  kind: 'lfsr';
  /** The register, box 1 first. */
  register: number[];
  taps: number[];
  /** The bits that have left so far, first out first. */
  stream: number[];
  clocks: number;
  /** A new bit has just entered box 1. */
  entered: boolean;
  /** The register has come round to its starting bits. */
  back: boolean;
}

function lfsrFrames(): LfsrFrame[] | undefined {
  const { trace } = runLfsr(LFSR_SIZE, BEST_TAPS[LFSR_SIZE], LFSR_SEED, LFSR_MESSAGE);
  if (!trace) return undefined;
  const base = { kind: 'lfsr' as const, taps: trace.taps };
  const frames: LfsrFrame[] = [{ ...base, register: trace.seed, stream: [], clocks: 0, entered: false, back: false }];
  const stream: number[] = [];
  // The clocks, then the step that says the register has repeated. Encrypting the message is left to the page.
  for (const step of trace.steps) {
    if (step.kind === 'clock') {
      stream.push(step.out!);
      frames.push({ ...base, register: step.next, stream: [...stream], clocks: step.clocks, entered: true, back: false });
    } else if (step.kind === 'period') {
      frames.push({ ...base, register: step.next, stream: [...stream], clocks: step.clocks, entered: false, back: true });
    }
  }
  return sample(frames);
}

function LfsrPicture({ frame }: { frame: LfsrFrame }) {
  const n = frame.register.length;
  const pitch = 10;
  const left = 40 - (n * pitch - 2) / 2;
  const out = slots(Math.max(frame.stream.length, 7), 2);
  // Every bit keeps one number for its whole life, counted in the order the bits leave, so its box can glide
  // along the register and then drop into the keystream row.
  const inRegister = frame.register.map((bit, box) => {
    const tone: Tone = frame.back ? 'done' : box === 0 && frame.entered ? 'move' : frame.taps.includes(box + 1) ? 'look' : 'idle';
    return { id: frame.clocks + n - 1 - box, bit, x: left + box * pitch, y: 8, tone };
  });
  const gone = frame.stream.map((bit, k) => ({ id: k, bit, x: out.x(k), y: 37, tone: 'cipher' as Tone }));
  const bits = [...gone, ...inRegister].sort((a, b) => a.id - b.id);
  return (
    <Canvas>
      {/* The register itself: the tray the bits move through. */}
      <Box x={left - 3} y={6} w={n * pitch + 4} h={15} tone="faint" />
      {bits.map((bit) => (
        <Box key={bit.id} w={8} h={11} tone={bit.tone} text={bit.bit} size={8} slide={{ x: bit.x, y: bit.y }} />
      ))}
    </Canvas>
  );
}

// ---------- RC4 ----------

/** The page's small size: eight values fit in one row. The key is the page's own example of one. */
export const RC4_SIZE = 8;
export const RC4_KEY = '1 2 3 6';
export const RC4_MESSAGE = '5';

export interface Rc4Frame {
  kind: 'rc4';
  /** The list S, in order of place. */
  s: number[];
  key: number[];
  /** The key value being mixed in, if any. */
  keyAt?: number;
  /** The two places just swapped, if any. */
  swap?: [number, number];
  /** The place whose value has just become keystream, if any. */
  t?: number;
  /** The two pointers, once the generator is running. */
  i?: number;
  j?: number;
}

function rc4Frames(): Rc4Frame[] | undefined {
  const { trace } = runRc4(RC4_SIZE, RC4_KEY, RC4_MESSAGE);
  if (!trace) return undefined;
  const frameOf = (step: Rc4Step): Rc4Frame => ({
    kind: 'rc4',
    s: step.s,
    key: trace.key,
    keyAt: step.keyAt,
    swap: step.swap,
    t: step.t,
    i: step.phase === 'ksa' ? undefined : step.i,
    j: step.phase === 'ksa' ? undefined : step.j,
  });
  // The list before the key touches it: the first step with its swap put back.
  const first = trace.steps[0];
  const untouched = [...first.s];
  const [a, b] = first.swap!;
  [untouched[a], untouched[b]] = [untouched[b], untouched[a]];
  const schedule = trace.steps.filter((step) => step.phase === 'ksa').map(frameOf);
  const generator = trace.steps.filter((step) => step.phase === 'move' || step.phase === 'output').map(frameOf);
  // The key schedule, thinned out, then the generator's swap and the value it picks.
  const start: Rc4Frame = { kind: 'rc4', s: untouched, key: trace.key };
  return [...sample([start, ...schedule], 7), ...generator.slice(0, 2)];
}

function Rc4Picture({ frame }: { frame: Rc4Frame }) {
  const place = slots(frame.s.length, 2);
  const keyFrom = Math.floor((frame.s.length - frame.key.length) / 2);
  const toneOf = (at: number): Tone => (frame.t === at ? 'cipher' : frame.swap?.includes(at) ? 'move' : 'idle');
  // Always in order of value, so each box keeps its number and glides to its new place.
  const boxes = frame.s.map((value, at) => ({ value, at })).sort((x, y) => x.value - y.value);
  const pointers = [
    { name: 'i', at: frame.i, y: 39 },
    { name: 'j', at: frame.j, y: 47.5 },
  ];
  return (
    <Canvas>
      {/* The key: one small box for each of its values, with no numbers so the list below is the only thing to read. */}
      {frame.key.map((_, k) => (
        <Box key={k} x={place.x(keyFrom + k)} y={6} w={place.width} h={7} tone="key" opacity={frame.keyAt === k ? 1 : 0.4} />
      ))}
      {boxes.map((box) => (
        <Box key={box.value} w={place.width} h={12} tone={toneOf(box.at)} text={box.value} size={7} slide={{ x: place.x(box.at), y: 17 }} />
      ))}
      {pointers.map((pointer) => (
        <g key={pointer.name} className="preview-move" style={{ transform: `translate(${place.x(pointer.at ?? 0) + place.width / 2}px, ${pointer.y}px)`, opacity: pointer.at === undefined ? 0 : 1 }}>
          <Label x={0} y={0} text={pointer.name} tone="look" />
        </g>
      ))}
    </Canvas>
  );
}

// ---------- ChaCha20 ----------

/** The block test of RFC 8439 section 2.3.2: key 00 to 1f, this nonce, block counter 1. */
export const CHACHA_KEY = Array.from({ length: 32 }, (_, i) => hex2(i)).join('');
export const CHACHA_NONCE = '000000090000004a00000000';
export const CHACHA_COUNTER = '1';
export const CHACHA_MESSAGE = 'A';

/** What one word of the grid is in a frame. */
type Cell = Origin | 'stirred' | 'changed' | 'stream';

export interface ChachaFrame {
  kind: 'chacha';
  /** The 16 words after the step. */
  words: number[];
  cells: Cell[];
}

function chachaFrames(): ChachaFrame[] | undefined {
  const { trace } = runChacha(CHACHA_KEY, CHACHA_NONCE, CHACHA_COUNTER, CHACHA_MESSAGE);
  if (!trace) return undefined;
  const { steps, start } = trace;
  // Round 1 after each of its four column quarter rounds, the first two diagonals of round 2, the last
  // round, and the words written out as keystream bytes.
  const columns = [0, 1, 2, 3].map((quarter) => steps.filter((step) => step.kind === 'line' && step.quarter === quarter).pop()!);
  const diagonals = steps.filter((step) => step.kind === 'quarter').slice(0, 2);
  const lastRound = steps.filter((step) => step.kind === 'round').pop()!;
  const bytes = steps.find((step) => step.kind === 'bytes')!;

  const frames: ChachaFrame[] = [{ kind: 'chacha', words: start, cells: [...ORIGIN] }];
  for (const step of [...columns, ...diagonals, lastRound]) {
    const before = frames[frames.length - 1].words;
    frames.push({
      kind: 'chacha',
      words: step.state,
      // A word that differs from the frame before has just changed. One that only differs from the start was
      // stirred earlier. One that still holds its starting value keeps the colour of where it came from.
      cells: step.state.map((word, k) => (word !== before[k] ? 'changed' : word !== start[k] ? 'stirred' : ORIGIN[k])),
    });
  }
  frames.push({ kind: 'chacha', words: bytes.state, cells: bytes.state.map(() => 'stream') });
  return frames;
}

const cellTone: Record<Cell, Tone> = {
  constant: 'faint',
  key: 'key',
  counter: 'accent',
  nonce: 'plain',
  stirred: 'idle',
  changed: 'move',
  stream: 'cipher',
};

function ChachaPicture({ frame }: { frame: ChachaFrame }) {
  return (
    <Canvas>
      {frame.cells.map((cell, k) => (
        <Box key={k} x={17 + (k % 4) * 12} y={7 + Math.floor(k / 4) * 11} w={10} h={9} tone={cellTone[cell]} />
      ))}
    </Canvas>
  );
}

// ---------- The kit ----------

export type StreamFrame = OtpFrame | LfsrFrame | Rc4Frame | ChachaFrame;

function frames(id: string): StreamFrame[] | undefined {
  if (id === 'one-time-pad') return otpFrames();
  if (id === 'lfsr') return lfsrFrames();
  if (id === 'rc4') return rc4Frames();
  if (id === 'chacha20') return chachaFrames();
  return undefined;
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as StreamFrame;
  if (one.kind === 'otp') return <OtpPicture frame={one} />;
  if (one.kind === 'lfsr') return <LfsrPicture frame={one} />;
  if (one.kind === 'rc4') return <Rc4Picture frame={one} />;
  return <ChachaPicture frame={one} />;
}

export const kit: PreviewKit = { frames, Picture };
