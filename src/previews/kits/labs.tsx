// The previews for the three labs: RSA, Diffie-Hellman and SHA-256.
//
// RSA and Diffie-Hellman are drawn the way their pages draw them: Alice on the left, Bob on the right, and
// values crossing the public line between them. SHA-256 is a small grid of bits that the rounds scramble.
// Every number in a picture comes from the lab's own functions (src/labs), run on a small fixed input.

import { diffieHellman, powTrace, rsaKeys } from '../../labs/numberTheory';
import { sha256 } from '../../labs/sha256';
import { MAX_FRAMES, sample, type PreviewKit } from '../index';
import { Box, Canvas, Line, PAD, WIDTH, slots, type Tone } from '../parts';

export const ids = ['rsa', 'diffie-hellman', 'sha-256'];

/** The width of a value's box, and where it sits on Alice's side and on Bob's side. */
const BOX = 20;
const ALICE = PAD;
const BOB = WIDTH - PAD - BOX;

/** The public line on one row: a dashed wire from Alice's side to Bob's. Boxes glide along it. */
function Wire({ y }: { y: number }) {
  return <Line from={[ALICE + 2, y]} to={[BOB + BOX - 2, y]} tone="faint" dashed />;
}

/* ---------- RSA ---------- */

/** The first example on the RSA page. Every number has one or two digits, so each fits in a small box. */
export const RSA = { p: 7, q: 11, e: 13, m: 5 };

export interface RsaFrame {
  kind: 'rsa';
  /** Alice's message. */
  m: number;
  /** Bob's private exponent, once he has made the keys. */
  d?: number;
  /** The public exponent, and whether it has been published (it is then on Alice's side). */
  e?: number;
  published: boolean;
  /** The ciphertext: the running result while Alice is still working it out, then the finished C. */
  c?: number;
  working: boolean;
  /** Whether C has crossed to Bob. */
  sent: boolean;
  /** The message Bob reads after decrypting. */
  read?: number;
}

/**
 * The same three calls the page makes (key generation, encryption, decryption), in the page's order. The
 * frames while Alice encrypts are rows of the square-and-multiply working: the result so far after each 1 bit.
 */
function rsaFrames(): RsaFrame[] {
  const keys = rsaKeys(RSA.p, RSA.q, RSA.e);
  const encryption = powTrace(RSA.m, keys.e, keys.n);
  const decryption = powTrace(encryption.result, keys.d, keys.n);

  const start: RsaFrame = { kind: 'rsa', m: RSA.m, published: false, working: false, sent: false };
  const made: RsaFrame = { ...start, d: keys.d, e: keys.e };
  const published: RsaFrame = { ...made, published: true };
  // The result so far only changes on a 1 bit of the exponent, so only those rows get a frame: a row for a
  // 0 bit would draw the same picture twice.
  const changes = encryption.rows.filter((row) => row.bit === 1);
  const working: RsaFrame[] = changes.map((row, i) => ({ ...published, c: row.y, working: i < changes.length - 1 }));
  const sent: RsaFrame = { ...published, c: encryption.result, sent: true };
  const read: RsaFrame = { ...sent, read: decryption.result };
  return sample([start, made, published, ...working, sent, read]);
}

/** Three rows: the message (Alice's, and the one Bob reads), the key pair, and the ciphertext on the line. */
function RsaPicture({ frame }: { frame: RsaFrame }) {
  const height = 12;
  const rows = [6, 22, 38];
  return (
    <Canvas>
      <Wire y={rows[1] + height / 2} />
      <Wire y={rows[2] + height / 2} />
      <Box key="m" x={ALICE} y={rows[0]} w={BOX} h={height} tone="plain" text={frame.m} />
      <Box key="read" x={BOB} y={rows[0]} w={BOX} h={height} tone={frame.read === undefined ? 'faint' : 'plain'} text={frame.read} />
      <Box key="d" x={BOB} y={rows[1]} w={BOX} h={height} tone={frame.d === undefined ? 'faint' : 'key'} text={frame.d} />
      {/* The public exponent is made beside Bob's private one, then crosses to Alice. */}
      <Box key="e" w={BOX} h={height} tone="key" text={frame.e} slide={{ x: frame.published ? ALICE : BOB - BOX - 4, y: rows[1] }} opacity={frame.e === undefined ? 0 : 1} />
      {/* The ciphertext is worked out on Alice's side, then crosses to Bob. */}
      <Box key="c" w={BOX} h={height} tone={frame.working ? 'look' : 'cipher'} text={frame.c} slide={{ x: frame.sent ? BOB : ALICE, y: rows[2] }} opacity={frame.c === undefined ? 0 : 1} />
    </Canvas>
  );
}

/* ---------- Diffie-Hellman ---------- */

/** The first example on the Diffie-Hellman page: a small prime, so every value has one or two digits. */
export const DH = { p: 23, g: 7, a: 3, b: 6 };

export interface DhFrame {
  kind: 'dh';
  /** The two private numbers, once each side has picked one. */
  a?: number;
  b?: number;
  /** Alice's public value, and whether it has crossed to Bob. */
  publicA?: number;
  sentA: boolean;
  /** Bob's public value, and whether it has crossed to Alice. */
  publicB?: number;
  sentB: boolean;
  /** The shared key as each side works it out. */
  keyAlice?: number;
  keyBob?: number;
}

/** One frame for each thing the page's steps add: a, b, A, A sent, B, B sent, Alice's key, Bob's key. */
function dhFrames(): DhFrame[] {
  const exchange = diffieHellman(DH.p, DH.g, DH.a, DH.b);
  const frames: DhFrame[] = [{ kind: 'dh', sentA: false, sentB: false }];
  const add = (change: Partial<DhFrame>) => frames.push({ ...frames[frames.length - 1], ...change });
  add({ a: exchange.a });
  add({ b: exchange.b });
  add({ publicA: exchange.publicA.result });
  add({ sentA: true });
  add({ publicB: exchange.publicB.result });
  add({ sentB: true });
  add({ keyAlice: exchange.keyAlice.result });
  add({ keyBob: exchange.keyBob.result });
  return sample(frames);
}

/** Four rows, read from the top: the private numbers, A crossing to Bob, B crossing to Alice, the same key on both sides. */
function DhPicture({ frame }: { frame: DhFrame }) {
  const height = 9.5;
  const rows = [6, 17.5, 29, 40.5];
  const held = (value: number | undefined, tone: Tone): Tone => (value === undefined ? 'faint' : tone);
  return (
    <Canvas>
      <Wire y={rows[1] + height / 2} />
      <Wire y={rows[2] + height / 2} />
      <Box key="a" x={ALICE} y={rows[0]} w={BOX} h={height} size={7} tone={held(frame.a, 'key')} text={frame.a} />
      <Box key="b" x={BOB} y={rows[0]} w={BOX} h={height} size={7} tone={held(frame.b, 'key')} text={frame.b} />
      <Box key="A" w={BOX} h={height} size={7} tone="plain" text={frame.publicA} slide={{ x: frame.sentA ? BOB : ALICE, y: rows[1] }} opacity={frame.publicA === undefined ? 0 : 1} />
      <Box key="B" w={BOX} h={height} size={7} tone="plain" text={frame.publicB} slide={{ x: frame.sentB ? ALICE : BOB, y: rows[2] }} opacity={frame.publicB === undefined ? 0 : 1} />
      {/* The shared key has the colour it has on the page, so it is not mistaken for a private number. */}
      <Box key="keyAlice" x={ALICE} y={rows[3]} w={BOX} h={height} size={7} tone={held(frame.keyAlice, 'cipher')} text={frame.keyAlice} />
      <Box key="keyBob" x={BOB} y={rows[3]} w={BOX} h={height} size={7} tone={held(frame.keyBob, 'cipher')} text={frame.keyBob} />
    </Canvas>
  );
}

/* ---------- SHA-256 ---------- */

/** The shortest official test message: three letters and a single block of 64 rounds. */
export const MESSAGE = 'abc';

export interface ShaFrame {
  kind: 'sha';
  message: string;
  /** The eight 32-bit words: the starting hash, then a to h after a round, then the digest. */
  words: number[];
  stage: 'start' | 'round' | 'digest';
}

/** The starting hash, seven of the 64 rounds evenly spread, and the digest. */
function shaFrames(): ShaFrame[] {
  const trace = sha256(MESSAGE);
  const block = trace.blocks[trace.blocks.length - 1];
  const rounds = sample(block.rounds, MAX_FRAMES - 2);
  return [
    { kind: 'sha', message: MESSAGE, words: block.hashBefore, stage: 'start' },
    ...rounds.map((round): ShaFrame => ({ kind: 'sha', message: MESSAGE, words: round.after, stage: 'round' })),
    { kind: 'sha', message: MESSAGE, words: trace.words, stage: 'digest' },
  ];
}

/** The first four bits of a word (its first hex digit), top bit first. */
export const topBits = (word: number) => [3, 2, 1, 0].map((bit) => ((word >>> (28 + bit)) & 1) === 1);

/**
 * The message on top. Under it one column for each of the eight words, showing the word's first hex digit as
 * four bits: there is no room for all 256. The bits jump about from round to round and settle, green, as the digest.
 */
function ShaPicture({ frame }: { frame: ShaFrame }) {
  const column = slots(frame.words.length);
  // In a round only a and e (columns 0 and 4) are newly computed. The other words moved along one place.
  const lit = (index: number): Tone => (frame.stage === 'digest' ? 'done' : frame.stage === 'start' ? 'idle' : index % 4 === 0 ? 'move' : 'look');
  return (
    <Canvas>
      {[...frame.message].map((letter, i) => (
        <Box key={`letter-${i}`} x={PAD + i * 12} y={6} w={10} h={10} size={7} tone="plain" text={letter} />
      ))}
      {frame.words.map((word, index) =>
        topBits(word).map((on, row) => (
          <Box key={`${index}-${row}`} x={column.x(index)} y={20 + row * 8} w={column.width} h={6} tone={on ? lit(index) : 'faint'} />
        )),
      )}
    </Canvas>
  );
}

/* ---------- the kit ---------- */

export type LabsFrame = RsaFrame | DhFrame | ShaFrame;

function frames(id: string): LabsFrame[] | undefined {
  if (id === 'rsa') return rsaFrames();
  if (id === 'diffie-hellman') return dhFrames();
  if (id === 'sha-256') return shaFrames();
  return undefined;
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as LabsFrame;
  if (one.kind === 'rsa') return <RsaPicture frame={one} />;
  if (one.kind === 'dh') return <DhPicture frame={one} />;
  return <ShaPicture frame={one} />;
}

export const kit: PreviewKit = { frames, Picture };
