// The previews for the strings topics. Each one is a row of letter boxes, coloured by the topic's own steps:
// the four searches slide a pattern (or a hash) along under the text, the palindrome grows outwards from a
// centre, and run-length encoding collapses each run into a count and a letter.

import { runHorspool } from '../../packs/strings/horspool';
import { runKmp } from '../../packs/strings/kmp';
import { runNaive } from '../../packs/strings/naive';
import { runPalindrome } from '../../packs/strings/palindrome';
import { runRabinKarp, type RkStep } from '../../packs/strings/rabinKarp';
import { runEncode } from '../../packs/strings/rle';
import type { SearchStep, Tone as Mark, Tones as Marks } from '../../packs/strings/search';
import { MAX_FRAMES, sample, type PreviewKit } from '../index';
import { Box, Canvas, slots, type Tone } from '../parts';

export const ids = ['naive-string-search', 'kmp', 'rabin-karp', 'boyer-moore-horspool', 'longest-palindrome', 'run-length-encoding'];

/**
 * The same text and pattern for the naive search, KMP and Horspool, so the three pictures can be compared:
 * the naive search tries places 0, 1 and 2, KMP jumps from 0 straight to 2 keeping one matched letter, and
 * Horspool compares from the right and also jumps from 0 to 2. The match is at 2.
 */
export const TEXT = 'ababac';
export const PATTERN = 'abac';

/**
 * For Rabin-Karp: with base 10 and modulus 13 the window "cca" has the same hash as the pattern "abc" (6),
 * so the run has one false alarm at place 1 before the real match at place 3.
 */
export const RK_TEXT = 'accabc';
export const RK_PATTERN = 'abc';
export const RK_BASE = 10;
export const RK_MODULUS = 13;

/** The longest palindrome is "anana", in the middle of the word and not the whole of it. */
export const PALINDROME_TEXT = 'banana';

/** One long run and one short one: six letters become the four characters 4a2b. */
export const RLE_TEXT = 'aaaabb';

/** A pattern sliding under a text: the naive search, KMP and Horspool. */
export interface SearchFrame {
  kind: 'search';
  text: string;
  pattern: string;
  /** Where the pattern's first letter sits under the text. */
  shift: number;
  textMarks: Mark[];
  patternMarks: Mark[];
  /** Where each match found so far starts. */
  found: number[];
}

/** Rabin-Karp: the window's hash over the pattern's hash, sliding under the text. */
export interface HashFrame {
  kind: 'hash';
  text: string;
  /** The pattern's length, which is the window's width. */
  width: number;
  shift: number;
  textMarks: Mark[];
  /** The window's hash and the pattern's hash, once they are known. */
  t: number | null;
  p: number | null;
  verdict: RkStep['verdict'];
  found: number[];
}

/** The longest palindrome: the letters, and which of them the best so far covers. */
export interface MirrorFrame {
  kind: 'mirror';
  text: string;
  marks: Mark[];
  best: { start: number; length: number };
}

/** Run-length encoding: the letters, and under them one box for each run read so far. */
export interface RunsFrame {
  kind: 'runs';
  text: string;
  marks: Mark[];
  runs: { from: number; length: number; text: string; done: boolean }[];
}

export type StringsFrame = SearchFrame | HashFrame | MirrorFrame | RunsFrame;

/** The marks of a row as a list, one for each letter. Letters a step does not mention are idle. */
const row = (marks: Marks, length: number): Mark[] => Array.from({ length }, (_, i) => marks[i] ?? 'idle');

const searchFrames = (text: string, pattern: string, steps: SearchStep[]): SearchFrame[] =>
  steps.map((step) => ({
    kind: 'search',
    text,
    pattern,
    shift: step.shift,
    textMarks: row(step.text, text.length),
    patternMarks: row(step.pattern, pattern.length),
    found: step.found,
  }));

/**
 * Cuts a run down like sample() does, but never drops the first frame, the last one, or a frame that `must`
 * names. Those are the moments the picture is about (a mismatch, a false alarm, a match being found); an even
 * spread can step right over them. The frames in between are spread evenly over what room is left.
 */
export function pick<T>(items: T[], must: (item: T, i: number, all: T[]) => boolean, most = MAX_FRAMES): T[] {
  if (items.length <= most) return items;
  const kept: number[] = [];
  const rest: number[] = [];
  items.forEach((item, i) => (i === 0 || i === items.length - 1 || must(item, i, items) ? kept : rest).push(i));
  if (kept.length >= most) return sample(kept, most).map((i) => items[i]);
  const room = most - kept.length;
  // sample() needs room for two (it keeps both ends); with room for one, take the middle one.
  const extra = room === 1 ? [rest[Math.floor(rest.length / 2)]] : sample(rest, room);
  return [...kept, ...extra].sort((a, b) => a - b).map((i) => items[i]);
}

/** In a search, the frames to keep: a letter that did not match, and a match being found. */
const turningPoint = (frame: { textMarks: Mark[]; found: number[] }, i: number, all: { found: number[] }[]) =>
  frame.textMarks.includes('mismatch') || (i > 0 && frame.found.length > all[i - 1].found.length);

function frames(id: string): StringsFrame[] | undefined {
  switch (id) {
    case 'naive-string-search':
      return pick(searchFrames(TEXT, PATTERN, runNaive(TEXT, PATTERN).steps), turningPoint);
    case 'kmp': {
      // Only the search: while the table is built the steps compare the pattern with itself, not with the text.
      const trace = runKmp(TEXT, PATTERN);
      return pick(searchFrames(TEXT, PATTERN, trace.steps.slice(trace.searchStart)), turningPoint);
    }
    case 'boyer-moore-horspool': {
      // Only the search, for the same reason: the first steps fill in the shift table.
      const trace = runHorspool(TEXT, PATTERN);
      return pick(searchFrames(TEXT, PATTERN, trace.steps.slice(trace.searchStart)), turningPoint);
    }
    case 'rabin-karp': {
      const trace = runRabinKarp(RK_TEXT, RK_PATTERN, RK_BASE, RK_MODULUS);
      // Keep every hash comparison (line 3 of the pseudocode: a pink "differ" is the cheap skip that is the whole
      // point of Rabin-Karp), the false alarm and the real match. The letter-by-letter checks can be left out.
      const kept = pick(trace.steps, (step) => step.line === 3 || step.verdict === 'false-alarm' || step.verdict === 'match');
      return kept.map(
        (step): HashFrame => ({
          kind: 'hash',
          text: RK_TEXT,
          width: RK_PATTERN.length,
          shift: step.shift,
          textMarks: row(step.text, RK_TEXT.length),
          t: step.t,
          p: step.p,
          verdict: step.verdict,
          found: step.found,
        }),
      );
    }
    case 'longest-palindrome':
      return sample(
        runPalindrome(PALINDROME_TEXT).steps.map(
          (step): MirrorFrame => ({ kind: 'mirror', text: PALINDROME_TEXT, marks: row(step.tones, PALINDROME_TEXT.length), best: step.best }),
        ),
      );
    case 'run-length-encoding':
      return sample(
        runEncode(RLE_TEXT).steps.map(
          (step): RunsFrame => ({
            kind: 'runs',
            text: RLE_TEXT,
            marks: row(step.input, RLE_TEXT.length),
            runs: step.bands.map((band) => ({ from: band.from, length: band.length, text: band.text, done: band.done })),
          }),
        ),
      );
    default:
      return undefined;
  }
}

// ---------- Drawing ----------

/** The preview colour for each state a letter box has in the full simulations. */
const toneOf: Record<Mark, Tone> = {
  idle: 'idle',
  look: 'look',
  match: 'done',
  mismatch: 'move',
  known: 'done',
  faded: 'faint',
  output: 'cipher',
  empty: 'faint',
};
/** "Already known to match" is a softer green than "just matched", as on the pages. */
const strength = (mark: Mark) => (mark === 'known' ? 0.55 : 1);

const GAP = 2;

/** Whether a letter of the text lies inside a match that has been found. */
const inMatch = (found: number[], length: number, i: number) => found.some((start) => i >= start && i < start + length);

/** The text on top, and the pattern under it at the place it is being tried. Matches found stay green. */
function Search({ frame }: { frame: SearchFrame }) {
  const { text, pattern, shift, textMarks, patternMarks, found } = frame;
  const at = slots(text.length, GAP);
  // After the last try some searches move the pattern past the end of the text: it is then out of the picture.
  const fits = shift + pattern.length <= text.length;
  return (
    <Canvas>
      {[...text].map((letter, i) => {
        const mark = textMarks[i] === 'idle' && inMatch(found, pattern.length, i) ? 'match' : textMarks[i];
        return <Box key={i} x={at.x(i)} y={9} w={at.width} h={15} tone={toneOf[mark]} opacity={strength(mark)} text={letter} />;
      })}
      {[...pattern].map((letter, j) => (
        <Box
          key={j}
          w={at.width}
          h={15}
          tone={toneOf[patternMarks[j]]}
          opacity={fits ? strength(patternMarks[j]) : 0}
          text={letter}
          slide={{ x: at.x(shift + j), y: 32 }}
        />
      ))}
    </Canvas>
  );
}

/** How the hash comparison came out, as a colour for the window's hash. */
const verdictTone: Record<NonNullable<RkStep['verdict']>, Tone> = {
  equal: 'look',
  differ: 'move',
  match: 'done',
  'false-alarm': 'danger',
};

/** The text on top. Under its window, the window's hash, and under that the pattern's hash to compare it with. */
function Hash({ frame }: { frame: HashFrame }) {
  const { text, width, shift, textMarks, t, p, verdict, found } = frame;
  const at = slots(text.length, GAP);
  const wide = width * at.width + (width - 1) * GAP;
  return (
    <Canvas>
      {[...text].map((letter, i) => {
        const mark = textMarks[i] === 'idle' && inMatch(found, width, i) ? 'match' : textMarks[i];
        return <Box key={i} x={at.x(i)} y={6} w={at.width} h={14} tone={toneOf[mark]} opacity={strength(mark)} text={letter} />;
      })}
      <Box w={wide} h={11} tone={verdict ? verdictTone[verdict] : 'idle'} opacity={t === null ? 0.4 : 1} text={t ?? undefined} slide={{ x: at.x(shift), y: 24 }} />
      <Box w={wide} h={11} tone="faint" opacity={p === null ? 0.4 : 1} text={p ?? undefined} slide={{ x: at.x(shift), y: 38 }} />
    </Canvas>
  );
}

/** The letters, with the two ends being compared coloured, and a green line under the best palindrome so far. */
function Mirror({ frame }: { frame: MirrorFrame }) {
  const { text, marks, best } = frame;
  const at = slots(text.length, GAP);
  return (
    <Canvas>
      {[...text].map((letter, i) => (
        <Box key={i} x={at.x(i)} y={12} w={at.width} h={16} tone={toneOf[marks[i]]} opacity={strength(marks[i])} text={letter} />
      ))}
      {[...text].map((_, i) => (
        <Box key={i} x={at.x(i)} y={36} w={at.width} h={4} tone={i >= best.start && i < best.start + best.length ? 'done' : 'faint'} />
      ))}
    </Canvas>
  );
}

/** The letters on top. Under each run, one box with its count and letter: yellow while it is counted, orange once written. */
function Runs({ frame }: { frame: RunsFrame }) {
  const { text, marks, runs } = frame;
  const at = slots(text.length, GAP);
  return (
    <Canvas>
      {[...text].map((letter, i) => (
        // A letter the step says nothing about is plain input: blue.
        <Box key={i} x={at.x(i)} y={8} w={at.width} h={15} tone={marks[i] === 'idle' ? 'plain' : toneOf[marks[i]]} opacity={strength(marks[i])} text={letter} />
      ))}
      {/* A run of one letter has a narrow box, so its two characters are drawn a little smaller. */}
      {runs.map((run) => (
        <Box key={run.from} x={at.x(run.from)} y={32} w={run.length * at.width + (run.length - 1) * GAP} h={15} tone={run.done ? 'cipher' : 'look'} text={run.text} size={run.length === 1 ? 7 : 8} />
      ))}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as StringsFrame;
  switch (one.kind) {
    case 'search':
      return <Search frame={one} />;
    case 'hash':
      return <Hash frame={one} />;
    case 'mirror':
      return <Mirror frame={one} />;
    case 'runs':
      return <Runs frame={one} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
