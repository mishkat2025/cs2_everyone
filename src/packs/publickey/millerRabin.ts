// The Miller-Rabin primality test, and the Fermat test it improves on. A
// run writes n − 1 as 2^s × d, then for each witness a works out a^d mod n
// and squares it up to s − 1 times, looking for n − 1. No React here.

import { LabError, isPrime, powTrace, type PowTrace } from '../../labs/numberTheory';
import { gcd } from '../../ciphers/util';

/**
 * The largest n the page accepts. Squaring a number below n must stay below
 * 2^53 for JavaScript to get it exactly: 50 000 000² = 2.5 × 10^15 is safe.
 */
export const MAX_N = 50_000_000;
/** At most this many witnesses in one run, so the picture fits. */
export const MAX_WITNESSES = 6;

/** Why one witness decided what it did. */
export type Reason =
  /** a^d was 1 already: every later square is 1, so nothing can be learnt. */
  | 'one'
  /** n − 1 turned up in the chain, as it must when n is prime. */
  | 'minus-one'
  /** The chain reached 1 from a number other than ±1: a square root of 1 that a prime cannot have. */
  | 'root'
  /** The chain ended without reaching n − 1 or 1. */
  | 'never';

export interface WitnessRun {
  a: number;
  /** a^d, then each square, as far as the test went. */
  chain: number[];
  /** True when this witness proves n composite. */
  proves: boolean;
  reason: Reason;
  /** Square-and-multiply for a^d mod n. */
  pow: PowTrace;
}

export interface MrStep {
  note: string;
  /** The pseudocode line this step belongs to. */
  line: number;
  phase: 'split' | 'witness' | 'verdict';
  /** How many halvings of n − 1 are shown so far. */
  halvings: number;
  /** The witness being worked on, as an index into `runs`; -1 before the first. */
  witness: number;
  /** How many values of that witness's chain are shown. */
  shown: number;
  /** True once that witness has given its answer. */
  decided: boolean;
}

export interface MrTrace {
  n: number;
  s: number;
  d: number;
  /** n − 1, (n − 1)/2, ... down to d. */
  halves: number[];
  /** The witnesses that were tried, in order. */
  runs: WitnessRun[];
  /** Witnesses that were never needed, because an earlier one proved n composite. */
  unused: number[];
  result: 'composite' | 'probably prime';
  steps: MrStep[];
}

/** n − 1 = 2^s × d with d odd. */
export function split(n: number): { s: number; d: number; halves: number[] } {
  let d = n - 1;
  let s = 0;
  const halves = [d];
  while (d % 2 === 0) {
    d /= 2;
    s++;
    halves.push(d);
  }
  return { s, d, halves };
}

/** One witness, without recording steps. */
export function testWitness(n: number, a: number): WitnessRun {
  const { s, d } = split(n);
  const pow = powTrace(a, d, n);
  let x = pow.result;
  const chain = [x];
  if (x === 1) return { a, chain, proves: false, reason: 'one', pow };
  if (x === n - 1) return { a, chain, proves: false, reason: 'minus-one', pow };
  for (let r = 1; r < s; r++) {
    x = (x * x) % n;
    chain.push(x);
    if (x === n - 1) return { a, chain, proves: false, reason: 'minus-one', pow };
    // Once the chain is 1 it stays 1, so the test can stop here: it has failed.
    if (x === 1) return { a, chain, proves: true, reason: 'root', pow };
  }
  return { a, chain, proves: true, reason: 'never', pow };
}

/** True when a is a strong liar or n is prime: Miller-Rabin with this a says "probably prime". */
export const passesMillerRabin = (n: number, a: number) => !testWitness(n, a).proves;

/** True when the Fermat test with this a says "probably prime": a^(n−1) mod n = 1. */
export const passesFermat = (n: number, a: number) => powTrace(a, n - 1, n).result === 1;

/** Reads "2, 3, 5" into numbers. Anything that is not a whole number gives NaN. */
export function parseWitnesses(text: string): number[] {
  return text
    .split(/[\s,;]+/)
    .filter((part) => part.length > 0)
    .map((part) => (/^\d+$/.test(part) ? Number(part) : NaN));
}

/** Checks n and the witnesses. Throws a LabError that says what to type instead. */
function check(n: number, witnesses: number[]) {
  if (!Number.isInteger(n)) throw new LabError('Type a whole number to test, for example 561.');
  if (n < 5) throw new LabError('Type a number of at least 5. The test needs room for a witness between 2 and n − 2.');
  if (n > MAX_N) throw new LabError(`Keep n at or below ${MAX_N.toLocaleString('en-GB')} so every square can be worked out exactly.`);
  if (n % 2 === 0) throw new LabError(`${n} is even, so it is divisible by 2 and not prime. The test is only needed for odd numbers: try ${n + 1}.`);
  if (witnesses.length === 0) throw new LabError('Type at least one witness, for example 2, 3, 5.');
  if (witnesses.length > MAX_WITNESSES) throw new LabError(`Use at most ${MAX_WITNESSES} witnesses.`);
  for (const a of witnesses) {
    if (!Number.isInteger(a)) throw new LabError('Witnesses must be whole numbers separated by commas, for example 2, 3, 5.');
    if (a < 2 || a > n - 2) throw new LabError(`Each witness must be between 2 and n − 2 = ${n - 2}. ${a} is not.`);
  }
  if (new Set(witnesses).size !== witnesses.length) throw new LabError('Each witness should appear only once.');
}

/** The whole test as steps: the split of n − 1, then each witness's chain, then the verdict. */
export function runMillerRabin(n: number, witnesses: number[]): MrTrace {
  check(n, witnesses);
  const { s, d, halves } = split(n);
  const steps: MrStep[] = [];
  const runs: WitnessRun[] = [];
  let halvings = 0;
  const push = (step: Omit<MrStep, 'halvings'>) => steps.push({ ...step, halvings });

  /* Write n − 1 as 2^s × d. */
  halvings = 1;
  push({
    phase: 'split',
    line: 1,
    witness: -1,
    shown: 0,
    decided: false,
    note: `Start with n − 1 = ${n - 1}. It is even, because n is odd, so it can be halved at least once. Halve it until an odd number is left.`,
  });
  for (let i = 1; i < halves.length; i++) {
    halvings = i + 1;
    const last = i === halves.length - 1;
    push({
      phase: 'split',
      line: 1,
      witness: -1,
      shown: 0,
      decided: false,
      note: last
        ? `${halves[i - 1]} ÷ 2 = ${halves[i]}, which is odd. So n − 1 = 2^${s} × ${d}: s = ${s} halving${s === 1 ? '' : 's'} and d = ${d}.`
        : `${halves[i - 1]} ÷ 2 = ${halves[i]}, still even, so halve again.`,
    });
  }

  let proven = false;
  for (const a of witnesses) {
    const run = testWitness(n, a);
    runs.push(run);
    const w = runs.length - 1;
    const first = run.chain[0];
    push({
      phase: 'witness',
      line: 3,
      witness: w,
      shown: 1,
      decided: false,
      note: `Witness a = ${a}. Work out x = ${a}^${d} mod ${n} by square-and-multiply: x = ${first}.${
        first === 1 ? ' That is 1.' : first === n - 1 ? ` That is n − 1, which is the same as −1 modulo ${n}.` : ''
      }`,
    });
    if (run.reason === 'one' || (run.reason === 'minus-one' && run.chain.length === 1)) {
      push({
        phase: 'witness',
        line: 4,
        witness: w,
        shown: 1,
        decided: true,
        note:
          run.reason === 'one'
            ? `x = 1, so every square after it is 1 too and a prime would give the same. Witness ${a} finds nothing wrong: n passes for this a.`
            : `x = −1, so the next square is 1, exactly as a prime would behave. Witness ${a} finds nothing wrong: n passes for this a.`,
      });
      continue;
    }
    for (let r = 1; r < run.chain.length; r++) {
      const before = run.chain[r - 1];
      const x = run.chain[r];
      const decides = r === run.chain.length - 1 && run.reason === 'minus-one';
      push({
        phase: 'witness',
        line: decides ? 7 : 6,
        witness: w,
        shown: r + 1,
        decided: decides,
        note: decides
          ? `Square: ${before}² mod ${n} = ${x}, which is n − 1, or −1. The next square would be 1, just as for a prime. Witness ${a} finds nothing wrong: n passes for this a.`
          : x === 1
            ? `Square: ${before}² mod ${n} = 1. But ${before} is neither 1 nor −1, and modulo a prime the only square roots of 1 are 1 and −1. So n cannot be prime.`
            : `Square: ${before}² mod ${n} = ${x}. Not n − 1 yet${r < s - 1 ? ', so square again' : ''}.`,
      });
    }
    if (run.proves) {
      proven = true;
      const extra =
        run.reason === 'root'
          ? ` As a bonus, gcd(${run.chain.at(-2)! - 1}, ${n}) = ${gcd(run.chain.at(-2)! - 1, n)} is a factor of n.`
          : s === 1
            ? ` For a prime, a^d would have been 1 or n − 1, so ${a} is a witness that n is composite.`
            : ` For a prime, a^d would have been 1, or one of these ${s} values would have been n − 1. So ${a} is a witness that n is composite.`;
      push({
        phase: 'witness',
        line: run.reason === 'root' ? 8 : 9,
        witness: w,
        shown: run.chain.length,
        decided: true,
        note:
          run.reason === 'root'
            ? `Witness ${a} proves ${n} is composite.${extra}`
            : `The chain ended at ${run.chain.at(-1)} without reaching n − 1.${extra}`,
      });
      break;
    }
  }

  const unused = witnesses.slice(runs.length);
  const result = proven ? 'composite' : 'probably prime';
  const truth = isPrime(n);
  push({
    phase: 'verdict',
    line: proven ? (runs.at(-1)!.reason === 'root' ? 8 : 9) : 10,
    witness: runs.length - 1,
    shown: runs.at(-1)!.chain.length,
    decided: true,
    note: proven
      ? `Verdict: ${n} is composite, and that answer is certain.${unused.length > 0 ? ` The remaining witness${unused.length > 1 ? 'es are' : ' is'} not needed.` : ''}`
      : truth
        ? `Every witness passed, so ${n} is probably prime. It really is. Each witness that passes cuts the chance of a mistake to at most a quarter of what it was.`
        : `Every witness passed, so the test says "probably prime", but ${n} is composite. Each of these witnesses is a strong liar for ${n}. Add another witness to catch it.`,
  });

  return { n, s, d, halves, runs, unused, result, steps };
}

/* ---------- Fermat against Miller-Rabin, over every base ---------- */

export type BaseKind =
  /** a shares a factor with n: both tests catch it, and gcd gives a factor. */
  | 'factor'
  /** Both tests prove n composite. */
  | 'witness'
  /** Fermat is fooled, Miller-Rabin is not. */
  | 'fermat-liar'
  /** Both tests are fooled. */
  | 'strong-liar';

export interface BaseSurvey {
  n: number;
  /** One entry for each a from 2 to n − 2. */
  kinds: BaseKind[];
  counts: Record<BaseKind, number>;
}

/** The largest n the survey covers: one square per base must still fit on the page. */
export const MAX_SURVEY = 3000;

/** Runs both tests with every base from 2 to n − 2. */
export function surveyBases(n: number): BaseSurvey {
  if (!Number.isInteger(n) || n < 5 || n % 2 === 0 || n > MAX_SURVEY) {
    throw new LabError(`Choose an odd n from 5 to ${MAX_SURVEY}.`);
  }
  const kinds: BaseKind[] = [];
  const counts: Record<BaseKind, number> = { factor: 0, witness: 0, 'fermat-liar': 0, 'strong-liar': 0 };
  for (let a = 2; a <= n - 2; a++) {
    const kind: BaseKind =
      gcd(a, n) > 1 ? 'factor' : passesMillerRabin(n, a) ? 'strong-liar' : passesFermat(n, a) ? 'fermat-liar' : 'witness';
    kinds.push(kind);
    counts[kind]++;
  }
  return { n, kinds, counts };
}
