// Reading what the visitor typed on the Kadane and prefix sums pages:
// a list of whole numbers that may be negative, and a list of ranges.

export const MIN_VALUE = -99;
export const MAX_VALUE = 99;

/** A typed minus sign can arrive as a hyphen or as a real minus. Both mean the same. */
const tidy = (text: string) => text.replace(/[−–]/g, '-');

/** Reads "4, -1, 2" into numbers, or explains what is wrong with it. */
export function parseSigned(text: string, maxCount: number): { values?: number[]; error?: string } {
  const parts = tidy(text).split(/[\s,]+/).filter(Boolean);
  if (parts.length === 0) return { error: 'Enter some whole numbers, separated by commas. For example: 4, -1, 2.' };
  if (parts.length > maxCount) return { error: `Use at most ${maxCount} numbers so the picture fits.` };
  const values: number[] = [];
  for (const part of parts) {
    const value = Number(part);
    if (!/^[+-]?\d+$/.test(part) || value < MIN_VALUE || value > MAX_VALUE) {
      return { error: `"${part}" is not a whole number from ${MIN_VALUE} to ${MAX_VALUE}.` };
    }
    // "-0" would be drawn as a negative bar of no height, so treat it as 0.
    values.push(value === 0 ? 0 : value);
  }
  return { values };
}

/** A question about a stretch of the array: the positions from low to high, both included. */
export interface Range {
  low: number;
  high: number;
}

/** Reads "2-5, 0-9" into ranges of positions inside an array of n values, or explains what is wrong. */
export function parseRanges(text: string, n: number, maxCount: number): { ranges?: Range[]; error?: string } {
  const parts = tidy(text).split(/[,;]+/).map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return { error: 'Enter at least one range, written low-high. For example: 2-5.' };
  if (parts.length > maxCount) return { error: `Ask at most ${maxCount} questions at a time.` };
  const ranges: Range[] = [];
  for (const part of parts) {
    // "2-5", "2..5", "2 to 5" and a single position "4" are all accepted.
    const match = part.match(/^(\d+)(?:\s*(?:-|\.\.|:|to)\s*(\d+))?$/i);
    if (!match) return { error: `"${part}" is not a range. Write two positions with a hyphen between them, for example 2-5.` };
    const low = Number(match[1]);
    const high = Number(match[2] ?? match[1]);
    if (low > high) return { error: `In "${part}" the first position is after the second. Write the smaller one first.` };
    if (high > n - 1) return { error: `"${part}" goes past the end. The array has ${n} values, so the last position is ${n - 1}.` };
    ranges.push({ low, high });
  }
  return { ranges };
}

/** Negative numbers are written with a real minus sign, which is easier to read than a hyphen. */
export const show = (value: number) => (value < 0 ? `−${-value}` : `${value}`);
