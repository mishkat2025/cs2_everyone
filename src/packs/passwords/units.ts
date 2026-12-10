// Turning very large and very small numbers into words a person can read:
// "3 hours", "190 years", "2.4 billion". Shared by the password pages, which
// are all about how long an attack takes. No React here.

const MINUTE = 60;
const HOUR = 3600;
const DAY = 86_400;
export const YEAR = 31_557_600; // 365.25 days

/** Rounds to two significant figures and drops a trailing ".0". */
function twoFigures(value: number): string {
  if (value >= 100) return Math.round(value).toLocaleString('en-GB');
  const rounded = Number(value.toPrecision(2));
  return String(rounded);
}

const plural = (amount: string, unit: string) => `${amount} ${unit}${amount === '1' ? '' : 's'}`;

const BIG_NAMES: [number, string][] = [
  [1e12, 'trillion'],
  [1e9, 'billion'],
  [1e6, 'million'],
];

/** A count in words: 950, 12,000, 3.5 million, 10^31. */
export function formatCount(value: number): string {
  if (!Number.isFinite(value)) return 'more than can be counted';
  if (value < 1e6) return Math.round(value).toLocaleString('en-GB');
  if (value >= 1e15) return `10^${Math.floor(Math.log10(value))}`;
  for (const [size, name] of BIG_NAMES) {
    if (value >= size) return `${twoFigures(value / size)} ${name}`;
  }
  return String(value);
}

/** A length of time in the largest unit that fits: "0.4 seconds", "3 hours", "190 years", "10^21 years". */
export function formatDuration(seconds: number): string {
  if (!Number.isFinite(seconds)) return 'longer than can be counted';
  if (seconds <= 0) return 'no time at all';
  if (seconds < 0.001) return 'under a millisecond';
  if (seconds < 1) return plural(twoFigures(seconds * 1000), 'millisecond');
  if (seconds < MINUTE) return plural(twoFigures(seconds), 'second');
  if (seconds < HOUR) return plural(twoFigures(seconds / MINUTE), 'minute');
  if (seconds < DAY) return plural(twoFigures(seconds / HOUR), 'hour');
  if (seconds < YEAR) return plural(twoFigures(seconds / DAY), 'day');
  const years = seconds / YEAR;
  if (years < 1000) return plural(twoFigures(years), 'year');
  if (years < 1e6) return `${twoFigures(years / 1000)} thousand years`;
  return `${formatCount(years)} years`;
}

/** A short clock reading for a running simulation: "4.2 s", "3 min 20 s", "2 h 05 min", "3 d 4 h". */
export function formatClock(seconds: number): string {
  if (seconds < MINUTE) return `${Number(seconds.toFixed(1))} s`;
  if (seconds < HOUR) return `${Math.floor(seconds / MINUTE)} min ${String(Math.floor(seconds % MINUTE)).padStart(2, '0')} s`;
  if (seconds < DAY) return `${Math.floor(seconds / HOUR)} h ${String(Math.floor((seconds % HOUR) / MINUTE)).padStart(2, '0')} min`;
  if (seconds < YEAR) return `${Math.floor(seconds / DAY)} d ${Math.floor((seconds % DAY) / HOUR)} h`;
  return formatDuration(seconds);
}

/**
 * The marks along a time axis drawn on a log scale, from one second up to
 * far beyond the age of the universe (about 4.4 × 10^17 seconds).
 */
export const TIME_MARKS: { seconds: number; label: string }[] = [
  { seconds: 1, label: '1 s' },
  { seconds: MINUTE, label: '1 min' },
  { seconds: HOUR, label: '1 hour' },
  { seconds: DAY, label: '1 day' },
  { seconds: YEAR, label: '1 year' },
  { seconds: 100 * YEAR, label: '100 years' },
  { seconds: 1e6 * YEAR, label: '1 million years' },
  { seconds: 1.38e10 * YEAR, label: 'age of the universe' },
];

/**
 * Where a length of time falls on a log axis that runs from `min` to `max`
 * seconds: 0 at the left end, 1 at the right. Values off either end are
 * pinned to it.
 */
export function logPosition(seconds: number, min: number, max: number): number {
  if (seconds <= min) return 0;
  if (seconds >= max) return 1;
  return (Math.log10(seconds) - Math.log10(min)) / (Math.log10(max) - Math.log10(min));
}
