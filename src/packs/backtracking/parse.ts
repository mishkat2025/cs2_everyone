// Reads what the visitor typed into numbers and lists, or explains what is
// wrong with it. Nothing here throws: bad input becomes a message.

export type Parsed<T> = { value: T; error?: undefined } | { value?: undefined; error: string };

/** One whole number from `min` to `max`. */
export function parseWhole(text: string, name: string, min: number, max: number): Parsed<number> {
  const trimmed = text.trim();
  if (!/^-?\d+$/.test(trimmed) || Number(trimmed) < min || Number(trimmed) > max) {
    return { error: `${capital(name)} must be a whole number from ${min} to ${max}.` };
  }
  return { value: Number(trimmed) };
}

/** A list of whole numbers separated by commas or spaces. An empty list is allowed when `least` is 0. */
export function parseNumbers(
  text: string,
  name: string,
  { min, max, most, least = 1 }: { min: number; max: number; most: number; least?: number },
): Parsed<number[]> {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (parts.length < least) return { error: `Type some ${name}, separated by commas, for example 3, 1, 4.` };
  const bad = parts.find((part) => !/^-?\d+$/.test(part) || Number(part) < min || Number(part) > max);
  if (bad !== undefined) return { error: `"${bad}" in the ${name} is not a whole number from ${min} to ${max}.` };
  if (parts.length > most) return { error: `Use at most ${most} ${name} so the picture fits. There are ${parts.length}.` };
  return { value: parts.map(Number) };
}

/**
 * A short list of different items, for example "a b c" or "1, 2, 3". Each item
 * is one or two letters or digits, so it fits inside the drawing.
 */
export function parseItems(text: string, most: number): Parsed<string[]> {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (parts.length === 0) return { error: 'Type a few items separated by spaces, for example a b c.' };
  const bad = parts.find((part) => !/^[A-Za-z0-9]{1,2}$/.test(part));
  if (bad !== undefined) return { error: `"${bad}" is not a short item. Use one or two letters or digits for each item, for example a b c.` };
  const seen = new Set<string>();
  for (const part of parts) {
    if (seen.has(part)) return { error: `"${part}" appears twice. Use different items, so every result is different too.` };
    seen.add(part);
  }
  if (parts.length > most) return { error: `Use at most ${most} items so the tree fits. There are ${parts.length}.` };
  return { value: parts };
}

// A one-letter name such as n stays as it is: it stands for a variable.
const capital = (text: string) => (text.length === 1 ? text : text.charAt(0).toUpperCase() + text.slice(1));
