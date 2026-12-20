// The previews for the public-key pack. Each one is a miniature run of the topic's own steps:
//
//   elgamal             a message goes in blue, crosses as two orange numbers, and comes out blue again
//   elliptic-curves     the points of a small curve, with double-and-add hopping from point to point
//   digital-signatures  Alice makes h and s from m; m and s travel; Bob's h and v match and turn green
//   miller-rabin        one row of squarings per witness; one passes (green), the next proves "composite" (red)
//   chinese-remainder   a 3 by 5 board of the numbers 0 to 14: one row, then one column, leave a single cell
//   secret-sharing      a secret on the left edge, four shares dealt as points, three of them bring it back

import { runCrt } from '../../packs/publickey/crt';
import { curvePoints, runMultiply, type MarkTone } from '../../packs/publickey/curve';
import { runElGamal, type ValueName } from '../../packs/publickey/elgamal';
import { runMillerRabin } from '../../packs/publickey/millerRabin';
import { runShamir } from '../../packs/publickey/shamir';
import { runSignature, type SigValue, type Verdict } from '../../packs/publickey/signature';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, Label, Line, slots, type Tone } from '../parts';

export const ids = ['elgamal', 'elliptic-curves', 'digital-signatures', 'miller-rabin', 'chinese-remainder', 'secret-sharing'];

/** Drops a frame that would draw the same picture as the one before it. */
function distinct<T>(frames: T[]): T[] {
  return frames.filter((frame, i) => i === 0 || JSON.stringify(frame) !== JSON.stringify(frames[i - 1]));
}

// ---------- ElGamal ----------
// A prime of 23 keeps every number to two digits. With g = 5, x = 6, m = 7 and k = 3 all five numbers on
// the picture are different, so the message is not mistaken for part of the ciphertext.

export const ELGAMAL = { p: 23, g: 5, x: 6, m: 7, k: 3 };

type ElGamalSpot = 'h' | 'c1' | 'c2' | 'out';

export interface ElGamalFrame {
  kind: 'elgamal';
  m: number;
  /** Each number once the steps have worked it out. */
  h?: number;
  c1?: number;
  c2?: number;
  out?: number;
  /** The number being worked on. */
  look?: ElGamalSpot;
  /** True once the pair is with Bob. */
  arrived: boolean;
}

/**
 * The box each step is working towards. The shared secret is not drawn: it is the work behind c2, and later
 * behind the answer, so those boxes stay "being worked on" until their own number is known.
 */
const elgamalSpot: Record<ValueName, ElGamalSpot> = {
  h: 'h',
  k: 'c1',
  c1: 'c1',
  sAlice: 'c2',
  c2: 'c2',
  sBob: 'out',
  sInverse: 'out',
  recovered: 'out',
};
/** The step value that fills each box. */
const elgamalFills: Record<ElGamalSpot, ValueName> = { h: 'h', c1: 'c1', c2: 'c2', out: 'recovered' };

function elgamalFrames(): ElGamalFrame[] {
  const { p, g, x, m, k } = ELGAMAL;
  const trace = runElGamal(p, g, x, m, k);
  return sample(
    distinct(
      trace.steps.map((step): ElGamalFrame => {
        const spot = elgamalSpot[step.focus];
        const known = (name: ValueName) => step.known.includes(name);
        return {
          kind: 'elgamal',
          m: trace.m,
          h: known('h') ? trace.h : undefined,
          c1: known('c1') ? trace.c1 : undefined,
          c2: known('c2') ? trace.c2 : undefined,
          out: known('recovered') ? trace.recovered : undefined,
          look: known(elgamalFills[spot]) ? undefined : spot,
          arrived: step.phase === 'decrypt',
        };
      }),
    ),
  );
}

function ElGamalPicture({ frame }: { frame: ElGamalFrame }) {
  const tone = (spot: ElGamalSpot, when: Tone): Tone => (frame[spot] !== undefined ? when : frame.look === spot ? 'look' : 'faint');
  // The pair waits next to Alice, then glides over to Bob.
  const across = frame.arrived ? 42 : 24;
  return (
    <Canvas>
      {/* Bob's public key, above the channel. */}
      <Box key="h" x={31} y={6} w={18} h={11} tone={tone('h', 'key')} text={frame.h} />
      {/* Alice's message on the left. */}
      <Box key="m" x={6} y={27} w={16} h={13} tone="plain" text={frame.m} />
      <Box key="c1" w={14} h={11} slide={{ x: across, y: 21 }} tone={tone('c1', 'cipher')} text={frame.c1} />
      <Box key="c2" w={14} h={11} slide={{ x: across, y: 34 }} tone={tone('c2', 'cipher')} text={frame.c2} />
      {/* What Bob gets back, on the right. */}
      <Box key="out" x={58} y={27} w={16} h={13} tone={tone('out', 'plain')} text={frame.out} />
    </Canvas>
  );
}

// ---------- Elliptic curves ----------
// The page's own first example: the curve y² = x³ + 2x + 2 over the field of 17, the point P = (5, 1) and
// k = 13. The curve has 18 points to draw, and 13 = 1101 in binary gives four doublings and three additions.
// The first doubling (of the point at infinity) changes nothing on the board, so it has no frame of its own.

export const CURVE = { a: 2, b: 2, p: 17, k: 13, P: { x: 5, y: 1 } };

export interface CurveFrame {
  kind: 'curve';
  p: number;
  /** Every point of the curve, always in the same order. A point the step marks has a tone. */
  points: { x: number; y: number; tone?: Tone }[];
}

const markTone: Record<MarkTone, Tone> = {
  plain: 'plain',
  compare: 'look',
  done: 'done',
  violet: 'accent',
  cyan: 'accent',
  key: 'key',
  bar: 'idle',
};

function curveFrames(): CurveFrame[] {
  const { a, b, p, k, P } = CURVE;
  const trace = runMultiply(a, b, p, k, P);
  const all = curvePoints(trace.curve);
  return sample(
    distinct(
      trace.steps.map((step): CurveFrame => ({
        kind: 'curve',
        p,
        points: all.map(({ x, y }) => {
          // Later marks are drawn on top on the page, so the last one that names this point wins here too.
          // The point at infinity has no place on the board and is not drawn.
          const mark = step.marks.filter((one) => one.point && one.point.x === x && one.point.y === y).at(-1);
          return mark ? { x, y, tone: markTone[mark.tone] } : { x, y };
        }),
      })),
    ),
  );
}

function CurvePicture({ frame }: { frame: CurveFrame }) {
  const last = frame.p - 1;
  return (
    <Canvas>
      {frame.points.map((point) => (
        <Dot
          key={`${point.x},${point.y}`}
          x={10 + (point.x * 60) / last}
          y={46 - (point.y * 36) / last}
          r={point.tone ? 3.2 : 1.5}
          tone={point.tone ?? 'idle'}
        />
      ))}
    </Canvas>
  );
}

// ---------- Digital signatures ----------
// The page's own first example: Alice's key from the primes 61 and 53 with e = 17, and its default message.
// Nothing is changed on the way, so Bob's two numbers match.

export const SIGNATURE = { p: 61, q: 53, e: 17, message: 'Pay Bob 10 pounds' };

type SigSpot = 'h' | 's' | 'h2' | 'v';

export interface SignatureFrame {
  kind: 'signature';
  /** The numbers the steps have worked out so far. They are not written on the picture: four digits each is too many. */
  h?: number;
  s?: number;
  h2?: number;
  v?: number;
  look?: SigSpot;
  /** True once the message and the signature have been sent. */
  sent: boolean;
  /** Bob's answer, on the last frame. */
  verdict?: Verdict;
}

/** The box each step is working towards. Hashing is the first half of making h. */
const sigSpot: Partial<Record<SigValue, SigSpot>> = { digest: 'h', h: 'h', s: 's', digest2: 'h2', h2: 'h2', v: 'v' };

function signatureFrames(): SignatureFrame[] {
  const { p, q, e, message } = SIGNATURE;
  const trace = runSignature(p, q, e, message);
  return sample(
    distinct(
      trace.steps.map((step): SignatureFrame => {
        const known = (name: SigValue) => step.known.includes(name);
        const spot = sigSpot[step.focus];
        return {
          kind: 'signature',
          h: known('h') ? trace.h : undefined,
          s: known('s') ? trace.s : undefined,
          h2: known('h2') ? trace.h2 : undefined,
          v: known('v') ? trace.v : undefined,
          look: spot && !known(spot) ? spot : undefined,
          sent: known('sent'),
          verdict: known('verdict') ? trace.verdict : undefined,
        };
      }),
    ),
  );
}

/** The verdicts in which Bob accepts what arrived. */
const accepted: Verdict[] = ['valid', 'resigned', 'collision'];

function SignaturePicture({ frame }: { frame: SignatureFrame }) {
  const tone = (spot: SigSpot, when: Tone): Tone => (frame[spot] !== undefined ? when : frame.look === spot ? 'look' : 'faint');
  // Bob's two numbers turn green when they are equal, red when they are not.
  const answer: Tone | undefined = frame.verdict === undefined ? undefined : accepted.includes(frame.verdict) ? 'done' : 'danger';
  // Alice's column is on the left, Bob's on the right. The message and the signature stop in the middle,
  // where anyone can read them.
  const travel = frame.sent ? 32 : 6;
  return (
    <Canvas>
      <Line from={[66, 18]} to={[66, 38]} tone={answer ?? 'idle'} opacity={frame.h2 !== undefined && frame.v !== undefined ? 1 : 0} />
      <Box key="m" w={16} h={12} slide={{ x: travel, y: 6 }} tone="plain" text="m" />
      <Box key="h" x={6} y={22} w={16} h={12} tone={tone('h', 'idle')} text="h" />
      <Box key="s" w={16} h={12} slide={{ x: travel, y: 38 }} tone={tone('s', 'cipher')} text="s" />
      <Box key="h2" x={58} y={6} w={16} h={12} tone={answer ?? tone('h2', 'idle')} text="h" />
      <Box key="v" x={58} y={38} w={16} h={12} tone={answer ?? tone('v', 'idle')} text="v" />
    </Canvas>
  );
}

// ---------- Miller-Rabin ----------
// The page's own first example: 561, the smallest Carmichael number, with the witnesses 50, 2 and 3.
// 50 finds nothing wrong at once. 2 squares its way to 1 without passing n − 1, which proves 561 composite,
// so 3 is never needed.

export const MILLER_RABIN = { n: 561, witnesses: [50, 2, 3] };

export interface MillerRabinFrame {
  kind: 'miller-rabin';
  rows: {
    /** The witness. */
    a: number;
    tone: Tone;
    /** One cell for each value the chain may hold: a^d and then up to s − 1 squares. */
    cells: Tone[];
  }[];
}

function millerRabinFrames(): MillerRabinFrame[] {
  const trace = runMillerRabin(MILLER_RABIN.n, MILLER_RABIN.witnesses);
  const all = [...trace.runs.map((run) => run.a), ...trace.unused];
  return sample(
    distinct(
      trace.steps.map((step): MillerRabinFrame => ({
        kind: 'miller-rabin',
        rows: all.map((a, w) => {
          const run = trace.runs[w];
          // An earlier witness has finished; the current one is as far as the step says; a later one has not started.
          const started = run !== undefined && w <= step.witness;
          const shown = !started ? 0 : w < step.witness ? run.chain.length : step.shown;
          const decided = started && (w < step.witness || step.decided);
          const answer: Tone = run?.proves ? 'danger' : 'done';
          return {
            a,
            tone: decided ? answer : started ? 'look' : 'idle',
            cells: Array.from({ length: trace.s }, (_, i): Tone => (i >= shown ? 'faint' : i < shown - 1 ? 'idle' : decided ? answer : 'look')),
          };
        }),
      })),
    ),
  );
}

function MillerRabinPicture({ frame }: { frame: MillerRabinFrame }) {
  const columns = slots(Math.max(...frame.rows.map((row) => row.cells.length)), 2, 24);
  const height = Math.min(12, (44 - 4 * (frame.rows.length - 1)) / frame.rows.length);
  return (
    <Canvas>
      {frame.rows.map((row, r) => {
        const y = 6 + r * (height + 4);
        return (
          <g key={row.a}>
            <Label x={20} y={y + height / 2 + 3} anchor="end" text={row.a} tone={row.tone} />
            {row.cells.map((tone, i) => (
              <Box key={i} x={columns.x(i)} y={y} w={columns.width} h={height} tone={tone} />
            ))}
          </g>
        );
      })}
    </Canvas>
  );
}

// ---------- Chinese remainder theorem ----------
// Two congruences, x ≡ 2 (mod 3) and x ≡ 3 (mod 5), so the whole range 0 to 14 fits as a board of 3 rows
// and 5 columns: a number's row is its remainder by 3 and its column its remainder by 5. The first
// congruence keeps one row, the second one column, and the answer is where they cross.

export const CRT = [
  { a: 2, m: 3 },
  { a: 3, m: 5 },
];

export interface CrtFrame {
  kind: 'crt';
  /** The two moduli: how many rows and columns the board has. */
  rows: number;
  columns: number;
  /** One cell for each number from 0 to M − 1. */
  cells: { n: number; tone: Tone }[];
  /** The answer, once the steps have reached it. */
  x?: number;
}

function crtFrames(): CrtFrame[] {
  const trace = runCrt(CRT);
  const fits = (n: number, i: number) => n % trace.congruences[i].m === trace.congruences[i].a;
  return sample(
    distinct(
      trace.steps.map((step): CrtFrame => {
        const finished = step.phase === 'sum' || step.phase === 'check';
        return {
          kind: 'crt',
          rows: trace.congruences[0].m,
          columns: trace.congruences[1].m,
          x: finished ? trace.x : undefined,
          cells: Array.from({ length: trace.M }, (_, n) => {
            // Still possible: fits every congruence whose term is finished.
            const alive = trace.terms.slice(0, step.terms).every((_, i) => fits(n, i));
            // Being looked at: fits the congruence the step is working on, before its term is finished.
            const examined = step.index >= step.terms && fits(n, step.index);
            const tone: Tone = finished ? (n === trace.x ? 'done' : 'faint') : examined ? 'look' : step.terms === 0 ? 'idle' : alive ? 'plain' : 'faint';
            return { n, tone };
          }),
        };
      }),
    ),
  );
}

function CrtPicture({ frame }: { frame: CrtFrame }) {
  const columns = slots(frame.columns);
  const height = (44 - 2 * (frame.rows - 1)) / frame.rows;
  return (
    <Canvas>
      {frame.cells.map((cell) => (
        <Box
          key={cell.n}
          x={columns.x(cell.n % frame.columns)}
          y={6 + (cell.n % frame.rows) * (height + 2)}
          w={columns.width}
          h={height}
          tone={cell.tone}
          text={cell.n === frame.x ? cell.n : undefined}
        />
      ))}
    </Canvas>
  );
}

// ---------- Shamir secret sharing ----------
// The page's own field (31), secret (19), threshold (3) and seed (5), with four shares in place of five so
// that every step of the run has a frame of its own. Shares 1, 2 and 4 are brought together: three are
// enough, so the secret comes back.

export const SHAMIR = { p: 31, secret: 19, k: 3, n: 4, seed: 5, chosen: [1, 2, 4] };

export interface ShamirFrame {
  kind: 'shamir';
  p: number;
  /** How many shares there are, for the width of the plot. */
  n: number;
  /** The point at x = 0: the dealer's secret, and at the end what the combiners rebuilt. */
  secret: { y: number; tone: Tone };
  shares: { x: number; y: number; tone: Tone; dealt: boolean; joined: boolean }[];
}

function shamirFrames(): ShamirFrame[] {
  const { p, secret, k, n, seed, chosen } = SHAMIR;
  const trace = runShamir(p, secret, k, n, seed, chosen);
  const answer: Tone = trace.enough ? 'done' : 'danger';
  return sample(
    distinct(
      trace.steps.map((step): ShamirFrame => {
        const combining = step.phase === 'combine';
        const result = step.phase === 'result';
        return {
          kind: 'shamir',
          p,
          n,
          // While the shares are being combined nobody holds the secret, so its point is dimmed.
          secret: result ? { y: trace.recovered, tone: answer } : { y: trace.secret, tone: combining ? 'faint' : 'key' },
          shares: trace.shares.map((share, i) => {
            const turn = trace.chosen.findIndex((one) => one.x === share.x);
            const tone: Tone = result
              ? turn >= 0 ? answer : 'faint'
              : combining
                ? turn < 0 ? 'faint' : turn < step.combining ? 'done' : turn === step.combining ? 'look' : 'plain'
                : 'plain';
            return { x: share.x, y: share.y, tone, dealt: i < step.dealt, joined: result && turn >= 0 };
          }),
        };
      }),
    ),
  );
}

function ShamirPicture({ frame }: { frame: ShamirFrame }) {
  const px = (x: number) => 11 + (x * 58) / frame.n;
  const py = (y: number) => 47 - (y * 38) / (frame.p - 1);
  return (
    <Canvas>
      {/* The line x = 0, where the secret sits. */}
      <Line from={[px(0), 6]} to={[px(0), 50]} tone="faint" dashed />
      {frame.shares.map((share) => (
        <Line key={share.x} from={[px(share.x), py(share.y)]} to={[px(0), py(frame.secret.y)]} tone={share.tone} width={1} opacity={share.joined ? 0.7 : 0} />
      ))}
      {frame.shares.map((share) => (
        <Dot key={share.x} x={px(share.x)} y={py(share.y)} r={3.6} tone={share.tone} opacity={share.dealt ? 1 : 0} />
      ))}
      <Dot key="secret" x={px(0)} y={py(frame.secret.y)} r={4.4} tone={frame.secret.tone} />
    </Canvas>
  );
}

// ---------- The kit ----------

export type PublicKeyFrame = ElGamalFrame | CurveFrame | SignatureFrame | MillerRabinFrame | CrtFrame | ShamirFrame;

const makers: Record<string, () => PublicKeyFrame[]> = {
  elgamal: elgamalFrames,
  'elliptic-curves': curveFrames,
  'digital-signatures': signatureFrames,
  'miller-rabin': millerRabinFrames,
  'chinese-remainder': crtFrames,
  'secret-sharing': shamirFrames,
};

function frames(id: string): PublicKeyFrame[] | undefined {
  return ids.includes(id) ? makers[id]() : undefined;
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as PublicKeyFrame;
  switch (one.kind) {
    case 'elgamal':
      return <ElGamalPicture frame={one} />;
    case 'curve':
      return <CurvePicture frame={one} />;
    case 'signature':
      return <SignaturePicture frame={one} />;
    case 'miller-rabin':
      return <MillerRabinPicture frame={one} />;
    case 'crt':
      return <CrtPicture frame={one} />;
    case 'shamir':
      return <ShamirPicture frame={one} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
