// Square roots by bisection. The answer is trapped between low and high
// (low² ≤ n < high²) and every step tries the middle and keeps the half that
// still holds the root. First on whole numbers, which gives the integer
// square root, then on fractions between that and the next whole number,
// until low and high agree to the decimal places asked for.
//
// Every number is exact: a fraction is kept as a BigInt count of 1/2^k, so
// mid × mid ≤ n is never misjudged by rounding. No React here.

import { fmt, intIn } from './parse';

export const MAX_N = 1_000_000_000;
export const MAX_PLACES = 6;

/** A number num / 2^k. In the whole-number phase k is 0. */
export interface Dyadic {
  num: bigint;
  k: number;
}

export type Phase = 'whole' | 'decimal';

/** One try of the middle. */
export interface Probe {
  phase: Phase;
  low: Dyadic;
  mid: Dyadic;
  high: Dyadic;
  /** mid × mid, exactly. */
  midSquared: Dyadic;
  /** True when mid × mid ≤ n, so low moves up to mid. */
  fits: boolean;
}

export interface BisectStep {
  note: string;
  line: number;
  phase: Phase;
  /** The range before this step's choice. */
  low: Dyadic;
  high: Dyadic;
  /** The middle being tried, if any. */
  probe: Probe | null;
  /** How many probes are finished (shown in the history). */
  probes: number;
  done: boolean;
}

export interface BisectTrace {
  n: number;
  places: number;
  root: number;
  perfect: boolean;
  /** The answer with `places` decimals, cut off (not rounded), as text: "31.622". */
  answer: string;
  probes: Probe[];
  wholeProbes: number;
  steps: BisectStep[];
}

const pow2 = (k: number) => 1n << BigInt(k);
const pow10 = (d: number) => 10n ** BigInt(d);

/** The value as a JavaScript number, for drawing. */
export const toNumber = (x: Dyadic) => Number(x.num) / 2 ** x.k;

/** floor(x × 10^d) */
const floorScaled = (x: Dyadic, d: number) => (x.num * pow10(d)) / pow2(x.k);

/** A whole number with d decimals from its value times 10^d: 31622, 3 gives "31.622". */
export function withPlaces(scaled: bigint, d: number): string {
  if (d === 0) return fmt(scaled);
  const text = scaled.toString().padStart(d + 1, '0');
  return `${fmt(BigInt(text.slice(0, -d)))}.${text.slice(-d)}`;
}

/**
 * A dyadic number written out in decimal. It is exact when it has at most
 * `most` decimals; otherwise it is cut off and ends in "…".
 */
export function showDyadic(x: Dyadic, most = 8): string {
  if (x.k === 0) return fmt(x.num);
  // num / 2^k has exactly k decimals, because 1/2 = 0.5, 1/4 = 0.25 and so on.
  const shown = Math.min(x.k, most);
  const scaled = floorScaled(x, shown);
  const exact = x.k <= most;
  let text = withPlaces(scaled, shown);
  if (exact) text = text.replace(/0+$/, '').replace(/\.$/, '');
  return exact ? text : `${text}…`;
}

/** The integer square root, by BigInt bisection with no steps. */
export function isqrt(n: bigint): bigint {
  let low = 0n;
  let high = n + 1n;
  while (high - low > 1n) {
    const mid = (low + high) / 2n;
    if (mid * mid <= n) low = mid;
    else high = mid;
  }
  return low;
}

export function runBisection(nText: string, placesText: string): BisectTrace {
  const n = intIn(nText.replace(/[\s_,]/g, ''), 'the number n', 0, MAX_N);
  const places = intIn(placesText, 'the number of decimal places', 0, MAX_PLACES);
  const N = BigInt(n);

  const steps: BisectStep[] = [];
  const probes: Probe[] = [];
  let low: Dyadic = { num: 0n, k: 0 };
  let high: Dyadic = { num: N + 1n, k: 0 };

  const push = (note: string, line: number, phase: Phase, probe: Probe | null = null, done = false) =>
    steps.push({ note, line, phase, low, high, probe, probes: probes.length, done });

  push(
    `The square root of ${fmt(n)} is at least 0, and it is less than ${fmt(n + 1)} because ${fmt(n + 1)}² is bigger than ${fmt(n)}. So start with low = 0 and high = ${fmt(n + 1)}.`,
    1,
    'whole',
  );

  // Whole numbers: keep low² ≤ n < high² and halve the gap.
  while (high.num - low.num > 1n) {
    const mid: Dyadic = { num: (low.num + high.num) / 2n, k: 0 };
    const sq: Dyadic = { num: mid.num * mid.num, k: 0 };
    const fits = sq.num <= N;
    const probe: Probe = { phase: 'whole', low, mid, high, midSquared: sq, fits };
    probes.push(probe);
    const middle = `The middle of ${fmt(low.num)} and ${fmt(high.num)} is ${fmt(mid.num)}${(low.num + high.num) % 2n ? ' (rounded down)' : ''}.`;
    push(
      fits
        ? `${middle} ${fmt(mid.num)}² = ${fmt(sq.num)}, which is not more than ${fmt(n)}, so the root is at least ${fmt(mid.num)}: low moves up to ${fmt(mid.num)}.`
        : `${middle} ${fmt(mid.num)}² = ${fmt(sq.num)}, which is more than ${fmt(n)}, so the root is below ${fmt(mid.num)}: high moves down to ${fmt(mid.num)}.`,
      fits ? 4 : 5,
      'whole',
      probe,
    );
    if (fits) low = mid;
    else high = mid;
  }
  const wholeProbes = probes.length;
  const root = Number(low.num);
  const perfect = low.num * low.num === N;

  if (places === 0 || perfect) {
    push(
      perfect
        ? `low and high are next to each other, so the root is ${fmt(root)}. In fact ${fmt(root)}² = ${fmt(n)} exactly, so √${fmt(n)} = ${fmt(root)} with no decimals to find.`
        : `low and high are next to each other: ${fmt(root)}² = ${fmt(root * root)} ≤ ${fmt(n)} < ${fmt((root + 1) ** 2)} = ${fmt(root + 1)}². So the integer square root of ${fmt(n)} is ${fmt(root)}, found with ${wholeProbes} tries.`,
      perfect && places > 0 ? 9 : 6,
      'whole',
      null,
      true,
    );
    return { n, places, root, perfect, answer: perfect && places > 0 ? withPlaces(BigInt(root) * pow10(places), places) : fmt(root), probes, wholeProbes, steps };
  }

  // Decimals: the same halving on fractions between root and root + 1.
  low = { num: low.num, k: 0 };
  high = { num: low.num + 1n, k: 0 };
  push(
    `The integer square root is ${fmt(root)}, since ${fmt(root)}² = ${fmt(root * root)} ≤ ${fmt(n)} < ${fmt((root + 1) ** 2)}. For decimals keep halving, now between ${fmt(root)} and ${fmt(root + 1)}, until low and high agree to ${places} decimal place${places > 1 ? 's' : ''}.`,
    8,
    'decimal',
  );
  // Each step works in halves of the previous unit: low and high double their counts as k grows.
  while (floorScaled(low, places) !== floorScaled(high, places)) {
    const k = low.k + 1;
    const lowK: Dyadic = { num: low.num * 2n, k };
    const highK: Dyadic = { num: high.num * 2n, k };
    const mid: Dyadic = { num: low.num + high.num, k };
    const sq: Dyadic = { num: mid.num * mid.num, k: 2 * k };
    const fits = sq.num <= N * pow2(2 * k);
    const probe: Probe = { phase: 'decimal', low, mid, high, midSquared: sq, fits };
    probes.push(probe);
    const m = showDyadic(mid);
    push(
      fits
        ? `The middle is ${m}, and ${m}² = ${showDyadic(sq, 6)} is not more than ${fmt(n)}: low moves up to ${m}.`
        : `The middle is ${m}, and ${m}² = ${showDyadic(sq, 6)} is more than ${fmt(n)}: high moves down to ${m}.`,
      fits ? 12 : 13,
      'decimal',
      probe,
    );
    low = fits ? mid : lowK;
    high = fits ? highK : mid;
  }
  const answer = withPlaces(floorScaled(low, places), places);
  push(
    `low = ${showDyadic(low)} and high = ${showDyadic(high)} start with the same ${places} decimal place${places > 1 ? 's' : ''}, and the root lies between them, so √${fmt(n)} = ${answer}… to ${places} place${places > 1 ? 's' : ''}. That took ${probes.length - wholeProbes} more halvings.`,
    14,
    'decimal',
    null,
    true,
  );
  return { n, places, root, perfect, answer, probes, wholeProbes, steps };
}
