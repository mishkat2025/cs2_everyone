// Reads what the visitor typed into words and lists of numbers, or explains
// what is wrong with it. Nothing here throws: bad input becomes a message.

export type Parsed<T> = { value: T; error?: undefined } | { value?: undefined; error: string };

/**
 * A word for a table's header: letters A to Z only, at most `max` of them.
 * Lowercase letters are made capitals so "Kitten" and "KITTEN" are the same.
 */
export function parseWord(text: string, name: string, max: number): Parsed<string> {
  const word = text.trim().toUpperCase();
  if (word === '') return { error: `Type a word for ${name}: letters A to Z.` };
  const bad = [...word].find((ch) => ch < 'A' || ch > 'Z');
  if (bad !== undefined) return { error: `"${bad === ' ' ? 'a space' : bad}" in ${name} is not a letter. Use the letters A to Z only, with no spaces.` };
  if (word.length > max) return { error: `${capital(name)} has ${word.length} letters. Use at most ${max} so the table fits.` };
  return { value: word };
}

/** A list of whole numbers separated by commas or spaces, each from `min` to `max`. */
export function parseNumbers(
  text: string,
  name: string,
  { min, max, most, least = 1 }: { min: number; max: number; most: number; least?: number },
): Parsed<number[]> {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (parts.length === 0) return { error: `Type some ${name}, separated by commas, for example 1, 3, 4.` };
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
    return { error: `${capital(name)} must be a whole number from ${min} to ${max}.` };
  }
  return { value: Number(trimmed) };
}

// A one-letter name such as n stays as it is: it stands for a variable.
const capital = (text: string) => (text.length === 1 ? text : text.charAt(0).toUpperCase() + text.slice(1));
