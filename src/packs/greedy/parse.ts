// Reads what the visitor typed into lists of numbers, pairs and points, or
// explains what is wrong with it. Nothing here throws: bad input becomes a message.

export type Parsed<T> = { value: T; error?: undefined } | { value?: undefined; error: string };

/** A list of whole numbers separated by commas or spaces, each from `min` to `max`. */
export function parseNumbers(
  text: string,
  name: string,
  { min, max, most, least = 1 }: { min: number; max: number; most: number; least?: number },
): Parsed<number[]> {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (parts.length === 0) return { error: `Type some ${name}, separated by commas, for example 4, 2, 7.` };
  const bad = parts.find((part) => !/^-?\d+$/.test(part) || Number(part) < min || Number(part) > max);
  if (bad !== undefined) return { error: `"${bad}" in the ${name} is not a whole number from ${min} to ${max}.` };
  if (parts.length > most) return { error: `Use at most ${most} ${name} so the picture fits. There are ${parts.length}.` };
  if (parts.length < least) return { error: `Type at least ${least} ${name}.` };
  return { value: parts.map(Number) };
}

/** One whole number from `min` to `max`. */
export function parseWhole(text: string, name: string, min: number, max: number): Parsed<number> {
  const trimmed = text.trim();
  if (!/^-?\d+$/.test(trimmed) || Number(trimmed) < min || Number(trimmed) > max) {
    return { error: `The ${name} must be a whole number from ${min} to ${max}.` };
  }
  return { value: Number(trimmed) };
}

/**
 * Pairs of whole numbers written "a-b" (or "a:b", or "a b" inside brackets)
 * and separated by commas, for example "1-4, 3-5". Each number is from `min` to `max`.
 */
export function parsePairs(
  text: string,
  name: string,
  { min, max, most, separator, example }: { min: number; max: number; most: number; separator: string; example: string },
): Parsed<[number, number][]> {
  const parts = text.split(/[,;\n]+/).map((part) => part.trim()).filter(Boolean);
  if (parts.length === 0) return { error: `Type some ${name}, for example ${example}.` };
  const pairs: [number, number][] = [];
  for (const part of parts) {
    const match = /^\(?\s*(-?\d+)\s*[-:/\s]\s*(-?\d+)\s*\)?$/.exec(part);
    if (!match) return { error: `"${part}" is not a pair of whole numbers. Write each one as two numbers joined by "${separator}", for example ${example}.` };
    const a = Number(match[1]);
    const b = Number(match[2]);
    if (a < min || a > max || b < min || b > max) return { error: `"${part}": both numbers must be from ${min} to ${max}.` };
    pairs.push([a, b]);
  }
  if (pairs.length > most) return { error: `Use at most ${most} ${name} so the picture fits. There are ${pairs.length}.` };
  return { value: pairs };
}

export type Point = { x: number; y: number };

/**
 * Points written "x,y" and separated by spaces or semicolons, for example
 * "10,20 30,45". Coordinates are whole numbers from 0 to `size`.
 */
export function parsePoints(text: string, { size, most, least }: { size: number; most: number; least: number }): Parsed<Point[]> {
  // Any mix of commas, spaces, semicolons and brackets is fine: the numbers are read in pairs.
  const bad = /[^\d\s,;()-]/.exec(text);
  if (bad) return { error: `"${bad[0]}" cannot be part of a point. Write each point as x,y with whole numbers, for example 20,35, and put a space between points.` };
  const numbers = text.match(/-?\d+/g) ?? [];
  if (numbers.length % 2 === 1) return { error: `The last point, ${numbers[numbers.length - 1]}, has only one number. Each point needs two: x,y.` };
  const points: Point[] = [];
  for (let i = 0; i < numbers.length; i += 2) {
    const x = Number(numbers[i]);
    const y = Number(numbers[i + 1]);
    if (x < 0 || x > size || y < 0 || y > size) return { error: `The point ${x},${y} is off the board. Both numbers must be from 0 to ${size}.` };
    points.push({ x, y });
  }
  if (points.length < least) return { error: `Place at least ${least} points: click on the board or type them as x,y.` };
  if (points.length > most) return { error: `Use at most ${most} points so the picture stays clear. There are ${points.length}.` };
  return { value: points };
}

/** Writes points back as text, in the same form parsePoints reads. */
export const pointsText = (points: Point[]) => points.map((p) => `${p.x},${p.y}`).join('  ');
