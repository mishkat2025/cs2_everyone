// The previews for the password topics. Each one is a miniature run of the topic's own steps:
//
//   password-storage   a word list sweeps a stolen table of six accounts, and the accounts fall
//   rainbow-tables     eight chains fill in, shrink to their two ends, and a stolen hash is looked up
//   password-strength  a password's characters, the bits it seems worth, and the fewer bits it is worth
//   brute-force        every two-digit PIN as a grid, the attacker's guesses, and the lockout that stops them
//
// Red is the attacker's part (a cracked account, a wrong guess, a guessable pattern) and green is what held.

import { LOCK_AFTER, runBruteForce } from '../../packs/passwords/bruteForce';
import { COLUMNS, STARTS, runRainbow } from '../../packs/passwords/rainbow';
import { EDITABLE, USERS, runAttack } from '../../packs/passwords/storage';
import { runStrength } from '../../packs/passwords/strength';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, PAD, WIDTH, fill, slots, type Tone } from '../parts';

export const ids = ['password-storage', 'rainbow-tables', 'password-strength', 'brute-force'];

// ---------- Storing passwords ----------

/** The way of storing the page opens with: a fast hash without a salt, where one hashed word is compared with every row. */
export const STORAGE_SCHEME = 'hash';
/** The password of the one editable account, as the page has it: a strong one that is not in the word list. */
export const STORAGE_PASSWORD = USERS[EDITABLE].password;

export interface StorageFrame {
  kind: 'storage';
  /** The first letter of each account's name. */
  names: string[];
  /** How many words the list has, and how many have been tried. */
  words: number;
  tried: number;
  /** The rows the word of this step is compared with, and the rows it matched. */
  rows: number[];
  hits: number[];
  cracked: boolean[];
  gaveUp: boolean[];
}

function storageFrames(): StorageFrame[] | undefined {
  const trace = runAttack(STORAGE_SCHEME, STORAGE_PASSWORD);
  if ('error' in trace) return undefined;
  const names = trace.rows.map((row) => row.name[0]);
  const none = trace.rows.map(() => false);
  // The leaked table before the first guess.
  const start: StorageFrame = { kind: 'storage', names, words: trace.words.length, tried: 0, rows: [], hits: [], cracked: none, gaveUp: none };
  const all = trace.steps.map((step, i): StorageFrame => {
    const before = trace.steps.slice(0, i + 1).reduce((most, one) => Math.max(most, one.wordIndex + 1), 0);
    return { kind: 'storage', names, words: trace.words.length, tried: before, rows: step.rows, hits: step.hits, cracked: step.cracked.map((password) => password !== null), gaveUp: step.gaveUp };
  });
  // Keep the steps where an account falls or is given up on, and the closing one: a word that matches nothing
  // only moves the mark along the word list, and the next kept step shows that too.
  const telling = all.filter((frame, i) => i === all.length - 1 || frame.hits.length > 0 || frame.gaveUp.some((gave, row) => gave && !all[i - 1]?.gaveUp[row]));
  return sample([start, ...telling]);
}

function Storage({ frame }: { frame: StorageFrame }) {
  const word = slots(frame.words, 1.5);
  const row = slots(frame.names.length);
  return (
    <>
      {/* The attacker's word list: the words tried so far, and the one being tried now. */}
      {Array.from({ length: frame.words }, (_, i) => {
        const now = i === frame.tried - 1 && frame.rows.length > 0;
        const tone: Tone = now ? (frame.hits.length > 0 ? 'danger' : 'look') : i < frame.tried ? 'faint' : 'idle';
        return <Box key={i} x={word.x(i)} y={9} w={word.width} h={7} tone={tone} />;
      })}
      {/* The stolen table, one box for each account. */}
      {frame.names.map((name, i) => {
        const tone: Tone = frame.cracked[i] ? 'danger' : frame.gaveUp[i] ? 'key' : frame.rows.includes(i) ? 'look' : 'idle';
        return <Box key={i} x={row.x(i)} y={26} w={row.width} h={20} tone={tone} text={name} />;
      })}
    </>
  );
}

// ---------- Rainbow tables ----------

/** The PIN the page opens with. Its hash is in the third chain of the pictured table, so the lookup finds it. */
export const RAINBOW_PIN = '8734';

export interface RainbowFrame {
  kind: 'rainbow';
  /** For every chain, how many of its columns are written in. */
  shown: number[];
  /** True once only the two ends of each chain are kept. */
  forgotten: boolean;
  focus: [number, number][];
  rebuilt: { chain: number; upTo: number; found: boolean } | null;
  /** True once the thief holds the stolen hash. */
  stolen: boolean;
  /** The latest guess: the column the stolen hash is assumed to sit in, and whether the walk from there met a chain's end. */
  walk: { from: number; met: boolean } | null;
  found: number | null;
}

function rainbowFrames(): RainbowFrame[] | undefined {
  const trace = runRainbow(RAINBOW_PIN, false);
  if ('error' in trace) return undefined;
  const frameOf = (step: (typeof trace.steps)[number]): RainbowFrame => {
    const walk = step.walks[step.walks.length - 1];
    return {
      kind: 'rainbow',
      shown: step.shown,
      forgotten: step.forgotten,
      focus: step.focus,
      rebuilt: step.rebuilt && { chain: step.rebuilt.chain, upTo: step.rebuilt.upTo, found: step.rebuilt.verdict === 'found' },
      stolen: step.phase === 'lookup',
      // A walk starts at the hash column 2k + 1 of the table.
      walk: walk ? { from: 2 * walk.k + 1, met: walk.matches.length > 0 } : null,
      found: step.found,
    };
  };
  // Half the frames for building the table and half for the lookup, which is the shorter but the more telling part.
  const build = trace.steps.filter((step) => step.phase === 'build').map(frameOf);
  const look = trace.steps.filter((step) => step.phase === 'lookup').map(frameOf);
  return [...sample(build, 5), ...sample(look, 4)];
}

function Rainbow({ frame }: { frame: RainbowFrame }) {
  const column = slots(COLUMNS, 1);
  const top = (chain: number) => PAD + chain * 4.4;
  const focused = (chain: number, at: number) => frame.focus.some(([c, col]) => c === chain && col === at);
  return (
    <>
      {/* The table: a row for each chain. PINs are blue and the hashes between them orange. */}
      {STARTS.map((_, chain) =>
        Array.from({ length: COLUMNS }, (_, at) => {
          const end = at === 0 || at === COLUMNS - 1;
          const again = frame.rebuilt?.chain === chain && at <= frame.rebuilt.upTo;
          const written = at < frame.shown[chain];
          const opacity = !written ? 0 : frame.forgotten && !end && !again ? 0.12 : 1;
          const tone: Tone =
            again && frame.rebuilt?.found && focused(chain, at) ? 'done' : focused(chain, at) ? 'look' : at % 2 === 0 ? 'plain' : 'cipher';
          return <Box key={`${chain}-${at}`} x={column.x(at)} y={top(chain)} w={column.width} h={3.4} tone={tone} opacity={opacity} />;
        }),
      )}
      {/* Under it, the walk from the stolen hash to the end of a chain. */}
      {Array.from({ length: COLUMNS }, (_, at) => {
        const walked = frame.walk !== null && at > frame.walk.from;
        const last = at === COLUMNS - 1;
        const tone: Tone = last && frame.walk?.met ? 'look' : at % 2 === 0 ? 'plain' : 'cipher';
        return <Box key={at} x={column.x(at)} y={46} w={column.width} h={4} tone={tone} opacity={walked ? 1 : 0} />;
      })}
      {/* The stolen hash. It slides to the column the thief is guessing. */}
      <Box w={column.width} h={4} tone={frame.found === null ? 'danger' : 'done'} slide={{ x: column.x(frame.walk?.from ?? 0), y: 46 }} opacity={frame.stolen ? 1 : 0} />
    </>
  );
}

// ---------- Password strength ----------

/** The password the page opens with: a word, a year and one symbol, which looks strong and is not. */
export const STRENGTH_PASSWORD = 'Summer2024!';

export interface StrengthFrame {
  kind: 'strength';
  chars: string[];
  /** The characters lit up in this step. */
  focus: number[];
  /** The characters inside a pattern the attacker knows, as far as the patterns have been found. */
  weak: number[];
  /** True once the cheapest split is known: every character is then either weak or counted as random. */
  settled: boolean;
  /** The bits the password seems worth, once counted, as a share of the bar (always 1). */
  naive: number | null;
  /** The bits worked out so far the attacker's way, as a share of the naive count. */
  real: number | null;
}

function strengthFrames(): StrengthFrame[] | undefined {
  const trace = runStrength(STRENGTH_PASSWORD);
  if ('error' in trace) return undefined;
  const inside = (spans: { start: number; end: number }[]) => trace.chars.map((_, i) => i).filter((i) => spans.some((span) => span.start <= i && i < span.end));
  const all = trace.steps.map((step): StrengthFrame => {
    // The cost of the longest stretch of the password worked out so far, and at the end the estimate itself.
    const known = step.best.filter((bits): bits is number => bits !== null);
    const soFar = step.bits ?? (known.length > 1 ? known[known.length - 1] : null);
    return {
      kind: 'strength',
      chars: trace.chars,
      focus: step.focus,
      weak: step.segments ? inside(step.segments.filter((segment) => segment.match)) : inside(trace.matches.slice(0, step.patternsShown)),
      settled: step.segments !== null,
      naive: step.naive === null ? null : 1,
      real: soFar === null ? null : soFar / trace.naive,
    };
  });
  return sample(all);
}

function Strength({ frame }: { frame: StrengthFrame }) {
  const slot = slots(frame.chars.length, 1);
  const bar = (share: number | null) => ({ transform: `translateX(${PAD}px) scaleX(${share ?? 0})`, opacity: share === null ? 0 : 1 });
  return (
    <>
      {frame.chars.map((ch, i) => {
        const tone: Tone = frame.weak.includes(i) ? 'danger' : frame.settled ? 'key' : frame.focus.includes(i) ? 'look' : 'plain';
        return <Box key={i} x={slot.x(i)} y={8} w={slot.width} h={13} tone={tone} text={ch} size={7} />;
      })}
      {/* The bits it seems worth (blue), and under it the bits it is worth to an attacker who knows the patterns (red). */}
      <rect x={0} y={28} width={WIDTH - 2 * PAD} height={7} rx={1.5} className={`preview-move ${fill.plain}`} style={bar(frame.naive)} />
      <rect x={0} y={40} width={WIDTH - 2 * PAD} height={7} rx={1.5} className={`preview-move ${fill.danger}`} style={bar(frame.real)} />
    </>
  );
}

// ---------- Brute force and lockouts ----------

/** Two digits, so that every PIN fits in the picture as a grid of 100. */
export const BRUTE_DIGITS = 2;
/** The page's example PIN for two digits. Counting up from 00 it is the 48th guess. */
export const BRUTE_PIN = '47';
/** The lockout is on: it is the defence the topic is named after, and it stops the run after five guesses. */
export const BRUTE_DEFENCES = { lockout: true, delay: false, rateLimit: false };

export interface BruteFrame {
  kind: 'brute';
  /** How many PINs there are, and how many the attacker has tried: the first `tried` of them. */
  space: number;
  tried: number;
  /** Where the real PIN sits in the attacker's order, counted from 0. */
  secret: number;
  found: boolean;
  locked: boolean;
}

function bruteFrames(): BruteFrame[] | undefined {
  const trace = runBruteForce(BRUTE_DIGITS, BRUTE_PIN, 'counting', BRUTE_DEFENCES);
  if ('error' in trace) return undefined;
  const frame = (tried: number, found: boolean, locked: boolean): BruteFrame => ({ kind: 'brute', space: trace.space, tried, secret: trace.position - 1, found, locked });
  // The closing step of the run makes no guess and would draw the same picture twice, so only the guessing steps are kept.
  const guessing = trace.steps.filter((step) => step.batch > 0);
  return sample([frame(0, false, false), ...guessing.map((step) => frame(step.tried, step.found, step.locked))]);
}

function Brute({ frame }: { frame: BruteFrame }) {
  const column = slots(10, 1);
  const pip = slots(LOCK_AFTER);
  // No guess here was right, so every guess made is a wrong try in a row.
  const wrong = frame.found ? 0 : Math.min(frame.tried, LOCK_AFTER);
  return (
    <>
      {/* Every PIN in the order the attacker tries them: ten to a row. */}
      {Array.from({ length: frame.space }, (_, i) => {
        const tone: Tone =
          i === frame.secret
            ? frame.found ? 'danger' : 'key'
            : i < frame.tried
              ? i === frame.tried - 1 && !frame.locked ? 'look' : 'danger'
              : frame.locked ? 'faint' : 'idle';
        return <Box key={i} x={column.x(i % 10)} y={PAD + Math.floor(i / 10) * 3.5} w={column.width} h={2.6} tone={tone} />;
      })}
      {/* The wrong tries the site allows before it locks the account. */}
      {Array.from({ length: LOCK_AFTER }, (_, i) => (
        <Box key={`try-${i}`} x={pip.x(i)} y={45} w={pip.width} h={5} tone={i < wrong ? 'danger' : 'idle'} />
      ))}
    </>
  );
}

// ---------- The kit ----------

type Frame = StorageFrame | RainbowFrame | StrengthFrame | BruteFrame;

const runs: Record<string, () => Frame[] | undefined> = {
  'password-storage': storageFrames,
  'rainbow-tables': rainbowFrames,
  'password-strength': strengthFrames,
  'brute-force': bruteFrames,
};

function frames(id: string): Frame[] | undefined {
  return Object.hasOwn(runs, id) ? runs[id]() : undefined;
}

function Picture({ frame: given }: { frame: unknown }) {
  const frame = given as Frame;
  return (
    <Canvas>
      {frame.kind === 'storage' && <Storage frame={frame} />}
      {frame.kind === 'rainbow' && <Rainbow frame={frame} />}
      {frame.kind === 'strength' && <Strength frame={frame} />}
      {frame.kind === 'brute' && <Brute frame={frame} />}
    </Canvas>
  );
}

export const kit: PreviewKit = { frames, Picture };
