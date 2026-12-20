// The previews for the block ciphers. Each one is a short run of the page's own trace:
//
//   s-des        eight bits in two halves under the two round keys: a key changes the left half, the halves
//                swap, the other key changes the new left half (the Feistel ladder).
//   aes          the 4 by 4 state, scrambled by the four operations of a round, one after the other.
//   block-modes  the same three blocks encrypted with ECB and then with CBC: ECB turns two equal blocks into
//                two equal ciphertext blocks, CBC chains them and the repeat is gone.

import { run as runAes, type AesStepKind } from '../../packs/block/aes';
import { bytesOfText, hexOf, parseHex, type Bytes } from '../../packs/block/bytes';
import { runChain, type ChainTrace } from '../../packs/block/modes';
import { run as runSdes, type Bits } from '../../packs/block/sdes';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Label, Line, PAD, fill, type Tone } from '../parts';

export const ids = ['s-des', 'aes', 'block-modes'];

// ---------- Simplified DES ----------

// The key and block the page opens with.
export const SDES_KEY = '1010000010';
export const SDES_BLOCK = '01110010';

export interface SdesFrame {
  kind: 'sdes';
  /** The eight bits of the block as they stand, left to right. */
  bits: Bits;
  /** The round keys, once the key schedule has made them. */
  k1?: Bits;
  k2?: Bits;
  /** The round key at work in this frame. */
  using?: 'K1' | 'K2';
  /** Whether the two halves have changed sides. */
  swapped: boolean;
  /** What this step did to the block: rearranged all of it, or rewrote the left half. */
  mark: 'none' | 'all' | 'left';
  /** The bits are the ciphertext. */
  final: boolean;
}

// The steps worth a frame: each round key, the first permutation, the end of each round, the swap, the result.
const SDES_SHOWN = ['k1', 'k2', 'ip', 'mix1', 'swap', 'mix2', 'ip-inverse'];

function sdesFrames(): SdesFrame[] {
  const trace = runSdes(SDES_KEY, SDES_BLOCK, 'encrypt');
  const now: SdesFrame = { kind: 'sdes', bits: trace.input, swapped: false, mark: 'none', final: false };
  const out: SdesFrame[] = [{ ...now }];
  for (const step of trace.steps) {
    const detail = step.detail;
    now.mark = 'none';
    if (step.id === 'k1' && detail.kind === 'permute') now.k1 = detail.output;
    if (step.id === 'k2' && detail.kind === 'permute') now.k2 = detail.output;
    if (step.id === 'xor1') now.using = trace.rounds[0].keyName;
    if (step.id === 'xor2') now.using = trace.rounds[1].keyName;
    if ((step.id === 'ip' || step.id === 'ip-inverse') && detail.kind === 'permute') {
      now.bits = detail.output;
      now.mark = 'all';
      now.using = undefined;
      now.final = step.id === 'ip-inverse';
    }
    if ((step.id === 'mix1' || step.id === 'mix2') && detail.kind === 'xor') {
      // The round rewrites the left half; the right half passes through.
      now.bits = [...detail.out, ...now.bits.slice(4)];
      now.mark = 'left';
    }
    if (step.id === 'swap' && detail.kind === 'permute') {
      now.bits = detail.output;
      now.swapped = true;
      now.using = undefined;
    }
    if (SDES_SHOWN.includes(step.id)) out.push({ ...now });
  }
  return out;
}

const HALF = 37; // from the left edge of one half to the left edge of the other

/** A round key as eight small squares: filled for a 1, dim for a 0. */
function KeyStrip({ x, bits, using }: { x: number; bits?: Bits; using: boolean }) {
  return (
    <g className="preview-fade" style={{ opacity: !bits ? 0.35 : using ? 1 : 0.6 }}>
      {Array.from({ length: 8 }, (_, i) => (
        <Box key={i} x={x + i * 4} y={8} w={3} h={8} tone={bits?.[i] ? 'key' : 'faint'} />
      ))}
    </g>
  );
}

function SdesPicture({ frame }: { frame: SdesFrame }) {
  // Each half keeps its four boxes for the whole run, so the swap is seen as the halves gliding past each other.
  const halves = [
    { name: 'a', bits: frame.swapped ? frame.bits.slice(4) : frame.bits.slice(0, 4), left: !frame.swapped },
    { name: 'b', bits: frame.swapped ? frame.bits.slice(0, 4) : frame.bits.slice(4), left: frame.swapped },
  ];
  const toneOf = (left: boolean): Tone => {
    if (frame.final) return 'cipher';
    if (frame.mark === 'all') return 'look';
    if (frame.mark === 'left' && left) return 'move';
    return 'plain';
  };
  return (
    <Canvas>
      <KeyStrip x={PAD} bits={frame.k1} using={frame.using === 'K1'} />
      <KeyStrip x={PAD + HALF} bits={frame.k2} using={frame.using === 'K2'} />
      {/* The key at work reaches down to the half it changes, which is always the one on the left. */}
      <Line from={[PAD + 15.5, 19]} to={[PAD + 15.5, 27]} tone="key" opacity={frame.using === 'K1' ? 1 : 0} />
      <Line from={[PAD + HALF + 15.5, 19]} to={[PAD + 24, 27]} tone="key" opacity={frame.using === 'K2' ? 1 : 0} />
      {halves.map((half) =>
        half.bits.map((bit, i) => (
          <Box key={half.name + i} w={7} h={14} tone={toneOf(half.left)} text={bit} slide={{ x: PAD + (half.left ? 0 : HALF) + i * 8, y: 30 }} />
        )),
      )}
    </Canvas>
  );
}

// ---------- AES ----------

// The first example on the page: the worked example of FIPS 197, appendix B.
export const AES_KEY = '2b7e1516 28aed2a6 abf71588 09cf4f3c';
export const AES_BLOCK = '3243f6a8 885a308d 313198a2 e0370734';

const bytesOf = (hex: string): Bytes => parseHex(hex, 'value', 16).bytes!;

export interface AesFrame {
  kind: 'aes';
  /** What this step was. 'start' is the empty state before the block is loaded. */
  op: AesStepKind | 'start';
  /** The 16 bytes of the state, column by column. Nothing before the block is loaded. */
  cells?: Bytes;
  /** Which bytes this step changed. */
  changed: boolean[];
}

function aesFrames(): AesFrame[] {
  const trace = runAes(bytesOf(AES_KEY), bytesOf(AES_BLOCK));
  // The block going in, the first key, every step of round 1, then the last key and the ciphertext.
  // (Rounds 2 to 9 repeat round 1, so they are left out.)
  const shown = trace.steps.filter(
    (step) => step.kind === 'load' || step.kind === 'output' || (step.kind === 'add' && (step.round === 0 || step.round === 10)) || (step.round === 1 && ['sub', 'shift', 'mix', 'add'].includes(step.kind)),
  );
  return [
    { kind: 'aes', op: 'start', changed: Array<boolean>(16).fill(false) },
    ...shown.map((step): AesFrame => ({ kind: 'aes', op: step.kind, cells: step.after, changed: step.after.map((byte, i) => byte !== step.before[i]) })),
  ];
}

/** A byte's value as how solid its square is drawn, so a changed byte looks changed. */
const solid = (byte: number) => 0.35 + (0.65 * byte) / 255;

// The four operations of a round, top to bottom: SubBytes, ShiftRows, MixColumns, AddRoundKey.
const AES_OPS: { op: AesStepKind; letter: string; tone: Tone }[] = [
  { op: 'sub', letter: 'S', tone: 'look' },
  { op: 'shift', letter: 'R', tone: 'look' },
  { op: 'mix', letter: 'M', tone: 'look' },
  { op: 'add', letter: 'K', tone: 'key' },
];

function AesPicture({ frame }: { frame: AesFrame }) {
  const toneOf = (i: number): Tone => {
    if (!frame.cells) return 'faint';
    if (frame.op === 'load') return 'plain';
    if (frame.op === 'output') return 'cipher';
    return frame.changed[i] ? 'move' : 'idle';
  };
  return (
    <Canvas>
      {/* The state: byte i sits in row i mod 4 of column i div 4. */}
      {Array.from({ length: 16 }, (_, i) => (
        <Box key={i} x={PAD + (i >> 2) * 11} y={6 + (i & 3) * 11} w={10} h={10} tone={toneOf(i)} opacity={frame.cells ? solid(frame.cells[i]) : 1} />
      ))}
      {AES_OPS.map((one, i) => (
        <Box key={one.op} x={56} y={7 + i * 11} w={18} h={9} size={7} text={one.letter} tone={frame.op === one.op ? one.tone : 'faint'} />
      ))}
    </Canvas>
  );
}

// ---------- Block cipher modes ----------

// The page's own key and IV, and the first two blocks of its opening message: 16 bytes, twice. With the
// padding that makes three blocks, the first two equal.
export const MODES_KEY = '2b7e1516 28aed2a6 abf71588 09cf4f3c';
export const MODES_IV = '00010203 04050607 08090a0b 0c0d0e0f';
export const MODES_MESSAGE = 'ATTACK AT DAWN!!ATTACK AT DAWN!!';

/** The bytes of a block that are drawn: four of the sixteen, evenly spread. */
export const drawn = (block: Bytes): Bytes => [0, 5, 10, 15].map((i) => block[i]);

export interface ModesFrame {
  kind: 'modes';
  mode: 'ecb' | 'cbc';
  /** Four bytes of each block. */
  plain: Bytes[];
  cipher: Bytes[];
  /** How many ciphertext blocks have been made so far. */
  known: number;
  /** For each ciphertext block made so far: is there another one exactly like it? */
  leak: boolean[];
  /** The block being encrypted, or -1. */
  at: number;
  finished: boolean;
}

function chainFrames(trace: ChainTrace, mode: 'ecb' | 'cbc'): ModesFrame[] {
  const out: ModesFrame[] = [];
  let known = 0;
  for (const step of trace.steps) {
    // CBC's XOR steps are left out: the link drawn with each encryption stands for them.
    if (step.kind !== 'pad' && step.kind !== 'encrypt' && step.kind !== 'done') continue;
    if (step.kind === 'encrypt') known = step.block + 1;
    const made = trace.cipher.slice(0, known).map((block) => hexOf(block));
    out.push({
      kind: 'modes',
      mode,
      plain: trace.plain.map(drawn),
      cipher: trace.cipher.map(drawn),
      known,
      leak: made.map((block, i) => made.some((other, j) => j !== i && other === block)),
      at: step.kind === 'encrypt' ? step.block : -1,
      finished: step.kind === 'done',
    });
  }
  return out;
}

function modesFrames(): ModesFrame[] {
  const key = bytesOf(MODES_KEY);
  const iv = bytesOf(MODES_IV);
  const message = bytesOfText(MODES_MESSAGE);
  const ecb = chainFrames(runChain('ecb', key, iv, message), 'ecb');
  // CBC starts from its first encrypted block: the empty stage has already been shown.
  const cbc = chainFrames(runChain('cbc', key, iv, message), 'cbc').slice(1);
  return [...ecb, ...cbc];
}

/** One block as four stripes, each as solid as its byte is large: equal blocks look equal. */
function Stripes({ x, y, bytes, tone, shown }: { x: number; y: number; bytes: Bytes; tone: Tone; shown: boolean }) {
  return (
    <g>
      <rect x={x} y={y} width={15} height={13} rx={1.5} className={fill.faint} />
      {bytes.map((byte, i) => (
        <rect key={i} x={x + i * 4} y={y} width={3} height={13} rx={1} className={`preview-move ${fill[tone]}`} style={{ opacity: shown ? solid(byte) : 0 }} />
      ))}
    </g>
  );
}

function ModesPicture({ frame }: { frame: ModesFrame }) {
  const x = (i: number) => 23 + i * 18;
  const leaking = frame.leak.some(Boolean);
  return (
    <Canvas>
      <Label x={PAD} y={47} anchor="start" size={7} text={frame.mode === 'ecb' ? 'ECB' : 'CBC'} tone={leaking ? 'danger' : frame.finished ? 'done' : 'idle'} />
      {/* The IV: the small block CBC mixes into the first block, so its dashed link has somewhere to start. */}
      <Box x={PAD} y={24} w={7} h={8} tone="idle" opacity={frame.mode === 'cbc' ? 1 : 0} />
      {frame.plain.map((bytes, i) => {
        const made = i < frame.known;
        // In CBC each block is first mixed with the ciphertext block before it (the first one with the IV).
        const chained = frame.mode === 'cbc' && made;
        return (
          <g key={i}>
            <Stripes x={x(i)} y={6} bytes={bytes} tone="plain" shown />
            <Line from={[x(i) + 7.5, 22]} to={[x(i) + 7.5, 34]} tone={frame.at === i ? 'look' : 'idle'} opacity={made ? 1 : 0.4} />
            <Line from={i === 0 ? [PAD + 9, 28] : [x(i - 1) + 15.5, 36]} to={i === 0 ? [x(0) + 6, 28] : [x(i) + 6, 28.5]} tone={i === 0 ? 'idle' : 'cipher'} dashed={i === 0} opacity={chained ? 1 : 0} />
            <Stripes x={x(i)} y={37} bytes={frame.cipher[i]} tone={frame.leak[i] ? 'danger' : 'cipher'} shown={made} />
          </g>
        );
      })}
    </Canvas>
  );
}

// ---------- The kit ----------

export type BlockFrame = SdesFrame | AesFrame | ModesFrame;

function frames(id: string): BlockFrame[] | undefined {
  if (id === 's-des') return sample(sdesFrames());
  if (id === 'aes') return sample(aesFrames());
  if (id === 'block-modes') return sample(modesFrames());
  return undefined;
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as BlockFrame;
  if (one.kind === 'sdes') return <SdesPicture frame={one} />;
  if (one.kind === 'aes') return <AesPicture frame={one} />;
  return <ModesPicture frame={one} />;
}

export const kit: PreviewKit = { frames, Picture };
