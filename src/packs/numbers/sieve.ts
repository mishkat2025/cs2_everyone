// The sieve of Eratosthenes. Every number from 2 to n starts unmarked; the
// smallest unmarked number is prime, and its multiples from its square
// upwards are crossed off. Once p × p passes n, whatever is left is prime.
// No React here.

import { fmt, intIn } from './parse';

export const MIN_LIMIT = 10;
export const MAX_LIMIT = 150;

/** What one square of the grid is showing. */
export type SieveCell =
  /** 0 and 1, which are neither prime nor composite. */
  | 'none'
  /** Not crossed off yet: might still be prime. */
  | 'open'
  /** Known to be prime. */
  | 'prime'
  /** Crossed off: a multiple of a smaller prime. */
  | 'crossed';

export interface SieveStep {
  note: string;
  /** The pseudocode line this step belongs to. */
  line: number;
  /** The state of every number from 0 to n after this step. */
  cells: SieveCell[];
  /** The number p the outer loop is on, or 0 when it is not running. */
  p: number;
  /** The multiple crossed off in this step (or found already crossed), or 0. */
  hit: number;
  /** True when `hit` had been crossed off before, by a smaller prime. */
  repeat: boolean;
  /** Numbers crossed off in this step (one, or every multiple of p at once). */
  crossedNow: number[];
  primesFound: number;
  crossedCount: number;
  /** Crossing-off moves made so far, counting numbers that were already crossed. */
  moves: number;
}

export interface SieveTrace {
  n: number;
  primes: number[];
  steps: SieveStep[];
}

/** Plain sieve without steps: the primes up to n. Used by the tests and the counters. */
export function primesUpTo(n: number): number[] {
  const crossed = new Array<boolean>(n + 1).fill(false);
  const primes: number[] = [];
  for (let p = 2; p * p <= n; p++) {
    if (crossed[p]) continue;
    for (let m = p * p; m <= n; m += p) crossed[m] = true;
  }
  for (let k = 2; k <= n; k++) if (!crossed[k]) primes.push(k);
  return primes;
}

/**
 * Runs the sieve up to n. With `grouped`, all the multiples of one prime are
 * crossed off in a single step; otherwise each multiple gets its own step.
 */
export function runSieve(limitText: string, grouped: boolean): SieveTrace {
  const n = intIn(limitText, 'the limit n', MIN_LIMIT, MAX_LIMIT);
  const cells: SieveCell[] = Array.from({ length: n + 1 }, (_, k) => (k < 2 ? 'none' : 'open'));
  const steps: SieveStep[] = [];
  let primesFound = 0;
  let crossedCount = 0;
  let moves = 0;

  const push = (note: string, line: number, p: number, hit = 0, repeat = false, crossedNow: number[] = []) =>
    steps.push({ note, line, cells: [...cells], p, hit, repeat, crossedNow, primesFound, crossedCount, moves });

  push(
    `Write down every number from 2 to ${n}. None is crossed off yet, so each one might be prime. 0 and 1 are left out: they are not prime.`,
    1,
    0,
  );

  let p = 2;
  for (; p * p <= n; p++) {
    if (cells[p] === 'crossed') {
      push(`${p} × ${p} = ${p * p} is at most ${n}, so the loop goes on. ${p} is already crossed off, so it is not prime and its multiples are crossed off too. Skip it.`, 3, p);
      continue;
    }
    cells[p] = 'prime';
    primesFound++;
    push(
      `${p} × ${p} = ${p * p} is at most ${n}, so the loop goes on. Nothing smaller crossed ${p} off, so ${p} is prime. Now cross off its multiples, starting at ${p * p}: the smaller ones were crossed off by smaller primes.`,
      4,
      p,
    );

    if (grouped) {
      const crossedNow: number[] = [];
      let repeats = 0;
      for (let m = p * p; m <= n; m += p) {
        moves++;
        if (cells[m] === 'crossed') repeats++;
        else {
          cells[m] = 'crossed';
          crossedCount++;
          crossedNow.push(m);
        }
      }
      const count = Math.floor((n - p * p) / p) + 1;
      push(
        `Cross off every ${ordinal(p)} number from ${p * p} to ${n}: ${count} of them. ${repeats === 0 ? 'None had been crossed off before.' : `${repeats} had already been crossed off by a smaller prime.`}`,
        5,
        p,
        0,
        false,
        crossedNow,
      );
    } else {
      for (let m = p * p; m <= n; m += p) {
        moves++;
        if (cells[m] === 'crossed') {
          push(`${m} = ${p} × ${m / p} is already crossed off: ${smallestFactor(m)} got there first. Crossing it again changes nothing.`, 5, p, m, true);
        } else {
          cells[m] = 'crossed';
          crossedCount++;
          push(`Cross off ${m} = ${p} × ${m / p}. It has ${p} as a factor, so it is not prime.`, 5, p, m, false, [m]);
        }
      }
    }
  }

  push(`The next number to try is ${p}, and ${p} × ${p} = ${p * p} is more than ${n}. Any composite number up to ${n} has a factor no bigger than √${n} ≈ ${Math.sqrt(n).toFixed(2)}, so every one has been crossed off already. Stop.`, 2, p);

  const rest: number[] = [];
  for (let k = 2; k <= n; k++) {
    if (cells[k] === 'open') {
      cells[k] = 'prime';
      primesFound++;
      rest.push(k);
    }
  }
  const primes = primesUpTo(n);
  push(
    `Every number still not crossed off is prime${rest.length ? `, from ${rest[0]} to ${rest.at(-1)}` : ''}. That makes ${primes.length} primes up to ${n}, found with ${fmt(moves)} crossing-off moves.`,
    6,
    0,
  );

  return { n, primes, steps };
}

/** The smallest prime factor of m (m ≥ 2). */
function smallestFactor(m: number): number {
  for (let d = 2; d * d <= m; d++) if (m % d === 0) return d;
  return m;
}

function ordinal(k: number): string {
  if (k === 2) return 'second';
  if (k === 3) return 'third';
  const tail = k % 10 === 1 && k % 100 !== 11 ? 'st' : k % 10 === 2 && k % 100 !== 12 ? 'nd' : k % 10 === 3 && k % 100 !== 13 ? 'rd' : 'th';
  return `${k}${tail}`;
}
