// A timing attack on a token check, and the constant-time fix. No React here.
//
// "Time" is simulated: it is the number of byte comparisons the server made
// before it answered. That keeps every run the same, and it is exactly the
// quantity a real attacker estimates with a stopwatch and many repeats.

/** The characters a token is made of here: the sixteen hex digits. */
export const ALPHABET = '0123456789abcdef';
/**
 * What the attacker puts in the places not yet worked out. It is not a hex
 * digit, so it can never match by luck and blur the picture.
 */
export const FILLER = '-';
export const MIN_LENGTH = 2;
export const MAX_LENGTH = 8;

/** What happened to one position of the guess: found equal, found different, or never looked at. */
export type Mark = 'same' | 'different' | 'skipped';

export interface Check {
  equal: boolean;
  /** How many byte comparisons the server made: the simulated time. */
  compared: number;
  marks: Mark[];
}

/** The leaky comparison: stop at the first byte that differs. */
export function leakyCheck(secret: string, guess: string): Check {
  const marks: Mark[] = [...secret].map(() => 'skipped');
  for (let i = 0; i < secret.length; i++) {
    if (guess[i] !== secret[i]) {
      marks[i] = 'different';
      return { equal: false, compared: i + 1, marks };
    }
    marks[i] = 'same';
  }
  return { equal: true, compared: secret.length, marks };
}

/** The fix: look at every byte whatever happens, and only then answer. */
export function constantTimeCheck(secret: string, guess: string): Check {
  let diff = 0;
  const marks: Mark[] = [];
  for (let i = 0; i < secret.length; i++) {
    const d = guess.charCodeAt(i) ^ secret.charCodeAt(i);
    diff |= d;
    marks.push(d === 0 ? 'same' : 'different');
  }
  return { equal: diff === 0, compared: secret.length, marks };
}

export type TimingKind = 'try' | 'pick' | 'found' | 'stuck';

export interface TimingStep {
  kind: TimingKind;
  /** The position of the secret being worked on (0 is the first byte). */
  position: number;
  /** The digit being tried, or the digit chosen on a "pick" step. */
  candidate: string;
  /** The whole guess that was sent. */
  guess: string;
  /** What the server did with it. */
  check: Check;
  /** The time measured so far for each digit at this position, in the order of ALPHABET. */
  costs: (number | null)[];
  /** The digits of the secret the attacker is sure of so far. */
  known: string;
  /** Running totals. */
  guesses: number;
  comparisons: number;
  note: string;
  /** The line of the comparison's pseudocode where the server stopped, or -1. */
  line: number;
}

export interface TimingTrace {
  secret: string;
  constantTime: boolean;
  steps: TimingStep[];
  /** The secret as the attacker ends up knowing it, or null when the attack gets nowhere. */
  recovered: string | null;
  guesses: number;
  /** How many guesses trying every token would take at worst: 16 to the power of the length. */
  bruteForce: number;
}

export const LEAKY_PSEUDOCODE = [
  'for i from 0 to length - 1',
  '  if guess[i] is not secret[i]',
  '    return false, at once',
  'return true',
];

export const CONSTANT_PSEUDOCODE = [
  'diff = 0',
  'for i from 0 to length - 1',
  '  diff = diff OR (guess[i] XOR secret[i])',
  'return diff is 0',
];

const ordinal = (position: number) => `byte ${position}`;

/** Runs the whole attack against one secret, with or without the defence. */
export function runTiming(secretText: string, constantTime: boolean): { trace: TimingTrace } | { error: string } {
  const secret = secretText.trim().toLowerCase();
  if (secret.length === 0) return { error: 'Type a secret token made of hex digits, for example c0de.' };
  const bad = [...secret].find((char) => !ALPHABET.includes(char));
  if (bad !== undefined) return { error: `"${bad}" is not a hex digit. Use only 0 to 9 and a to f, for example c0de.` };
  if (secret.length < MIN_LENGTH) return { error: `The token is too short. Type at least ${MIN_LENGTH} hex digits.` };
  if (secret.length > MAX_LENGTH) return { error: `The token is too long for the picture. Keep it to ${MAX_LENGTH} hex digits.` };

  const n = secret.length;
  const check = constantTime ? constantTimeCheck : leakyCheck;
  const steps: TimingStep[] = [];
  let known = '';
  let guesses = 0;
  let comparisons = 0;
  let recovered: string | null = null;

  attack: for (let position = 0; position < n; position++) {
    const costs: (number | null)[] = [...ALPHABET].map(() => null);
    let last: TimingStep | undefined;

    for (let c = 0; c < ALPHABET.length; c++) {
      const candidate = ALPHABET[c];
      const guess = known + candidate + FILLER.repeat(n - position - 1);
      const result = check(secret, guess);
      guesses++;
      comparisons += result.compared;
      costs[c] = result.compared;

      let note: string;
      let line: number;
      if (result.equal) {
        note = `Guess ${guess}: every byte matched and the server said yes. The token is ${guess}.`;
        line = 3;
      } else if (constantTime) {
        note = `Guess ${guess}: the server looked at all ${n} bytes before it said no. Time taken: ${result.compared}, the same as for every other guess.`;
        line = 3;
      } else {
        const at = result.compared - 1;
        note =
          at > position
            ? `Guess ${guess}: ${ordinal(position)} matched, so the server went on to ${ordinal(at)} before it found a difference. Time taken: ${result.compared}, one more than a wrong digit costs.`
            : `Guess ${guess}: the server found a difference at ${ordinal(at)} and stopped. Time taken: ${result.compared}.`;
        line = 2;
      }
      last = { kind: 'try', position, candidate, guess, check: result, costs: [...costs], known, guesses, comparisons, note, line };
      steps.push(last);

      if (result.equal) {
        recovered = guess;
        steps.push({
          ...last,
          kind: 'found',
          known: guess,
          line: -1,
          note: `The attacker has the whole token after ${guesses} guesses. Trying every possible token could have taken ${(16 ** n).toLocaleString('en-GB')}.`,
        });
        break attack;
      }
    }
    if (!last) break;

    // All sixteen digits have been timed. Is one bar taller than the rest?
    const measured = costs as number[];
    const tallest = Math.max(...measured);
    const winners = measured.filter((cost) => cost === tallest).length;
    if (winners !== 1) {
      steps.push({
        ...last,
        kind: 'stuck',
        candidate: '',
        line: -1,
        note:
          position === n - 1
            ? 'No digit was accepted, so the attack stops here.'
            : `All sixteen bars are ${tallest} high. The time no longer depends on the guess, so nothing tells the attacker which digit is right. All that is left is trying every token: up to ${(16 ** n).toLocaleString('en-GB')} guesses.`,
      });
      break;
    }
    const best = ALPHABET[measured.indexOf(tallest)];
    known += best;
    steps.push({
      ...last,
      kind: 'pick',
      candidate: best,
      known,
      line: -1,
      note: `The bar for ${best} is the tallest: ${tallest} against ${tallest - 1} for the rest. The server went one byte further, so ${ordinal(position)} of the secret is ${best}. Known so far: ${known}.`,
    });
  }

  return { trace: { secret, constantTime, steps, recovered, guesses, bruteForce: 16 ** n } };
}
