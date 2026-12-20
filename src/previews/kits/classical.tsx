// The previews for the classical cipher pack: Atbash, the Hill cipher, the Enigma machine and the attack on
// Vigenère. Every frame is read from the step list the topic's own page plays, run on a small fixed input.

import { letter } from '../../ciphers/util';
import { L, runEnigma, type EnigmaSettings } from '../../packs/classical/enigma';
import { runHill } from '../../packs/classical/hill';
import { runMirror } from '../../packs/classical/mirror';
import { SAMPLE_CIPHER_HISTORY } from '../../packs/classical/samples';
import { breakVigenere, vigenereEncrypt } from '../../packs/classical/vigenereAttack';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Label, Line, PAD, slots, type Tone } from '../parts';

export const ids = ['atbash', 'hill-cipher', 'enigma', 'vigenere-attack'];

// ---------- Atbash: a word, its mirror image, and the word again ----------

/** Three letters: with the two passes and the steps between them, the whole run is nine frames. */
export const MIRROR_WORD = 'cat';

export interface MirrorFrame {
  kind: 'mirror';
  word: string;
  /** The ciphertext, and the text after the second pass. */
  out: string;
  back: string;
  /** How many letters of each pass are written. */
  done1: number;
  done2: number;
  /** The pass and the letter just written, or -1. */
  pass: 1 | 2;
  at: number;
  finished: boolean;
}

function mirrorFrames(): MirrorFrame[] | undefined {
  const trace = runMirror(MIRROR_WORD, 'atbash').trace;
  if (!trace) return undefined;
  const { input: word, output: out, back } = trace;
  const start: MirrorFrame = { kind: 'mirror', word, out, back, done1: 0, done2: 0, pass: 1, at: -1, finished: false };
  return sample([
    start,
    ...trace.steps.map((step): MirrorFrame => ({ ...start, done1: step.done1, done2: step.done2, pass: step.pass, at: step.index, finished: step.kind === 'done' })),
  ]);
}

/** Three rows: the word, the mirrored word under it, and under that the word come back. */
function MirrorPicture({ frame }: { frame: MirrorFrame }) {
  const { word, out, back, done1, done2, pass, at, finished } = frame;
  const { width, x } = slots(word.length, 4, 14, 66);
  const row = (y: number, text: string, written: number, mine: boolean, tone: Tone) =>
    [...text].map((ch, i) => (
      <Box key={`${y}-${i}`} x={x(i)} y={y} w={width} h={12} tone={i >= written ? 'faint' : mine && i === at ? 'look' : tone} text={i < written ? ch : undefined} />
    ));
  return (
    <Canvas>
      {row(PAD, word, word.length, false, 'plain')}
      {row(PAD + 16, out, done1, pass === 1, 'cipher')}
      {row(PAD + 32, back, done2, pass === 2, finished ? 'done' : 'plain')}
    </Canvas>
  );
}

// ---------- Hill cipher: a key matrix times a block of two letters ----------

/** The classic 2 by 2 key (7 8 / 11 11) and a word of two blocks, so the picture shows the block changing. */
export const HILL_KEY = 'hill';
export const HILL_WORD = 'help';

export interface HillFrame {
  kind: 'hill';
  key: number[][];
  /** The block being multiplied (letters), or empty before the first. */
  input: string;
  /** The output letters of that block written so far. */
  output: string;
  /** The row of the key being used, or -1. */
  row: number;
  finished: boolean;
}

function hillFrames(): HillFrame[] | undefined {
  const trace = runHill(HILL_WORD, HILL_KEY, 2, 'encrypt').trace;
  if (!trace) return undefined;
  // The determinant steps come first and have nothing to show at this size: the picture starts when the
  // message is cut into blocks.
  const steps = trace.steps.filter((step) => step.kind === 'split' || step.kind === 'block' || step.kind === 'row' || step.kind === 'done');
  return sample(
    steps.map((step): HillFrame => {
      const block = step.block < 0 ? undefined : trace.blocks[step.block];
      return {
        kind: 'hill',
        key: trace.used,
        input: block ? block.input.map(letter).join('') : '',
        output: block
          ? block.output
              .slice(0, step.rowsDone)
              .map((n) => letter(n).toUpperCase())
              .join('')
          : '',
        row: step.kind === 'row' ? step.rowsDone - 1 : -1,
        finished: step.kind === 'done',
      };
    }),
  );
}

/** The key matrix on the left, the block in the middle, and the letters it becomes on the right. */
function HillPicture({ frame }: { frame: HillFrame }) {
  const { key, input, output, row, finished } = frame;
  const y = (r: number) => 15 + r * 14;
  return (
    <Canvas>
      {key.map((cells, r) => cells.map((value, c) => <Box key={`k${r}${c}`} x={PAD + c * 14} y={y(r)} w={12} h={12} size={7} tone={r === row ? 'look' : 'key'} text={value} />))}
      <Label x={36} y={31} text="×" tone="faint" />
      {key.map((_, r) => (
        <Box key={`p${r}`} x={40} y={y(r)} w={12} h={12} tone={input[r] ? 'plain' : 'faint'} text={input[r]} />
      ))}
      <Label x={57} y={31} text="→" tone="faint" />
      {key.map((_, r) => (
        <Box key={`c${r}`} x={62} y={y(r)} w={12} h={12} tone={!output[r] ? 'faint' : r === row ? 'look' : finished ? 'done' : 'cipher'} text={output[r]} />
      ))}
    </Canvas>
  );
}

// ---------- Enigma: the rotors turn, the current goes in, turns back and lights a lamp ----------

/**
 * The page's own starting settings and two key presses. From A D U the right rotor reaches its notch on the
 * first press, so the second press turns the middle rotor too.
 */
export const ENIGMA_SETTINGS: EnigmaSettings = { rotors: ['I', 'II', 'III'], rings: 'AAA', start: 'ADU', plugs: 'AV BS CG DL' };
export const ENIGMA_KEYS = 'HI';

export interface EnigmaFrame {
  kind: 'enigma';
  /** The three window letters, left to right, and which rotors have just turned. */
  windows: string[];
  turned: boolean[];
  /** The key held down and the lamp that is lit: empty when there is none. */
  key: string;
  lamp: string;
  /** How far the current has got: 0 nowhere, 1 in through the rotors, 2 turned back, 3 out to the lamp. */
  leg: number;
}

function enigmaFrames(): EnigmaFrame[] | undefined {
  const trace = runEnigma(ENIGMA_KEYS, ENIGMA_SETTINGS).trace;
  if (!trace) return undefined;
  const legs = { turn: 0, in: 1, reflect: 2, out: 3 };
  const start: EnigmaFrame = { kind: 'enigma', windows: trace.machine.start.map(L), turned: [false, false, false], key: '', lamp: '', leg: 0 };
  return sample([
    start,
    ...trace.steps.map((step): EnigmaFrame => {
      const press = trace.presses[step.press];
      return {
        kind: 'enigma',
        windows: press.after.map(L),
        turned: step.kind === 'turn' ? press.turned : [false, false, false],
        key: L(press.key),
        lamp: step.kind === 'out' ? L(press.lamp) : '',
        leg: legs[step.kind],
      };
    }),
  ]);
}

/**
 * The reflector at the far left, the three rotors with their window letters, and on the right the key (top)
 * and the lamp (bottom). The current runs left along the top, turns at the reflector and comes back along
 * the bottom.
 */
function EnigmaPicture({ frame }: { frame: EnigmaFrame }) {
  const { windows, turned, key, lamp, leg } = frame;
  return (
    <Canvas>
      <Box x={PAD} y={8} w={5} h={40} tone={leg === 2 ? 'look' : 'faint'} />
      {windows.map((ch, i) => (
        <Box key={i} x={15 + i * 15} y={8} w={12} h={40} tone={turned[i] ? 'move' : 'idle'} text={ch} />
      ))}
      {/* The two legs lie across the rotors, because the current goes through them. */}
      <Line from={[62, 14]} to={[11, 14]} tone="plain" width={1.5} opacity={leg >= 1 ? 1 : 0} />
      <Line from={[11, 42]} to={[62, 42]} tone="cipher" width={1.5} opacity={leg >= 3 ? 1 : 0} />
      <Box x={62} y={8} w={12} h={12} tone={key ? 'plain' : 'faint'} text={key || undefined} />
      <Box x={62} y={36} w={12} h={12} tone={lamp ? 'cipher' : 'faint'} text={lamp || undefined} />
    </Canvas>
  );
}

// ---------- Breaking Vigenère: the key length stands out, then the key letters appear ----------

/** The first example on the topic's page: a few sentences of English encrypted with a five-letter key. */
export const ATTACK_KEY = 'LEMON';
export const ATTACK_CIPHERTEXT = vigenereEncrypt(SAMPLE_CIPHER_HISTORY, ATTACK_KEY);

export interface AttackFrame {
  kind: 'attack';
  /** How many key lengths are tried in all: one place for a bar each. */
  tried: number;
  /** The score of each key length measured so far, from 1 up, as a share (0 to 1) of the tallest bar. */
  bars: number[];
  /** The key length just measured, counted from 0 (-1 for none). */
  at: number;
  /** The key length the attack settled on, or 0 while it is not known. */
  length: number;
  /** The key letters recovered so far. */
  found: string;
}

function attackFrames(): AttackFrame[] | undefined {
  const trace = breakVigenere(ATTACK_CIPHERTEXT).trace;
  if (!trace) return undefined;
  // Bars are drawn from a floor a little under the score of patternless letters, so the peaks stand out.
  const floor = 0.03;
  const bars = trace.ic.slice(1).map((value) => Math.min(1, Math.max(0.1, (value - floor) / Math.max(trace.best - floor, 0.001))));
  const frameOf = (step: (typeof trace.steps)[number]): AttackFrame => ({
    kind: 'attack',
    tried: trace.maxKey,
    // Only the lengths measured by this step: the picture does not show a score before the attack has it.
    bars: bars.slice(0, step.icShown),
    at: step.kind === 'ic' ? step.icShown - 1 : -1,
    length: step.lengthKnown ? trace.length : 0,
    found: trace.columns
      .slice(0, step.columnsSolved)
      .map((column) => letter(column.shift).toUpperCase())
      .join(''),
  });
  // The search for repeated sequences comes first and has nothing to show at this size. The picture is the
  // two later stages: three moments of the measuring, the choice of length, then one key letter at a time.
  const of = (kind: string) => trace.steps.filter((step) => step.kind === kind);
  return [...sample(of('ic'), 3), ...of('length'), ...sample(of('column'), 5)].map(frameOf);
}

/** A bar for each key length tried, with the chosen length in green, and under them the key being filled in. */
function AttackPicture({ frame }: { frame: AttackFrame }) {
  const { tried, bars, at, length, found } = frame;
  const bar = slots(tried, 2);
  const cell = slots(Math.max(length, 1), 2, 10, 70);
  const base = 30;
  return (
    <Canvas>
      {Array.from({ length: tried }, (_, i) => {
        // A length not measured yet is a short dim stub that marks its place.
        const measured = i < bars.length;
        const height = measured ? bars[i] * (base - PAD) : 3;
        // The chosen length and its multiples score alike: only the chosen one is marked.
        const tone: Tone = !measured ? 'faint' : i === at ? 'look' : i + 1 === length ? 'done' : 'idle';
        return <Box key={`b${i}`} x={bar.x(i)} y={base - height} w={bar.width} h={height} tone={tone} />;
      })}
      {Array.from({ length }, (_, i) => (
        <Box key={`k${i}`} x={cell.x(i)} y={36} w={cell.width} h={14} tone={found[i] ? 'key' : 'faint'} text={found[i]} />
      ))}
    </Canvas>
  );
}

// ---------- The kit ----------

export type ClassicalFrame = MirrorFrame | HillFrame | EnigmaFrame | AttackFrame;

const runs: Record<string, () => ClassicalFrame[] | undefined> = {
  atbash: mirrorFrames,
  'hill-cipher': hillFrames,
  enigma: enigmaFrames,
  'vigenere-attack': attackFrames,
};

function frames(id: string): ClassicalFrame[] | undefined {
  return Object.hasOwn(runs, id) ? runs[id]() : undefined;
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as ClassicalFrame;
  switch (one.kind) {
    case 'mirror':
      return <MirrorPicture frame={one} />;
    case 'hill':
      return <HillPicture frame={one} />;
    case 'enigma':
      return <EnigmaPicture frame={one} />;
    case 'attack':
      return <AttackPicture frame={one} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
