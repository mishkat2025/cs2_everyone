// Reading numbers from the text boxes of the numbers pages, and turning bad
// input into a message for the page. No React here.

/** Input the page cannot run. The message says what to type instead. */
export class InputError extends Error {}

/** Throws an InputError with this message. */
export function reject(message: string): never {
  throw new InputError(message);
}

/** Reads a whole number (possibly negative) from a text box. Empty text, decimals and words give NaN. */
export const readInt = (text: string) => (/^\s*[-−]?\d+\s*$/.test(text) ? Number(text.trim().replace('−', '-')) : NaN);

/** Reads a whole number and checks it lies from low to high, or throws an InputError naming the box. */
export function intIn(text: string, name: string, low: number, high: number): number {
  const value = readInt(text);
  const range = `a whole number from ${fmt(low)} to ${fmt(high)}`;
  if (text.trim() === '') reject(`Type ${name}: ${range}.`);
  if (!Number.isSafeInteger(value)) reject(`${capital(name)} must be ${range}.`);
  if (value < low || value > high) reject(`${capital(name)} must be ${range}; ${fmt(value)} is out of range.`);
  return value;
}

/** A number written with thin groups, as on the rest of the site: 65 535. Negative numbers get a real minus sign. */
export function fmt(n: number | bigint): string {
  const negative = n < 0;
  const digits = (negative ? -BigInt(n) : BigInt(n)).toString();
  const grouped = digits.length > 4 ? digits.replace(/\B(?=(\d{3})+(?!\d))/g, ' ') : digits;
  return negative ? `−${grouped}` : grouped;
}

/** A number with a real minus sign but no grouping, for sums written inline: −7. */
export const signed = (n: number | bigint) => (n < 0 ? `−${-BigInt(n)}` : String(n));

/** The same, in brackets when negative, for use after × or −: 2 × (−1). */
export const operand = (n: number | bigint) => (n < 0 ? `(−${-BigInt(n)})` : String(n));

const capital = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * Runs a calculation that may reject its input. An InputError becomes a
 * message for the page to show; anything else is a real bug and is thrown on.
 */
export function attempt<T>(run: () => T): { result?: T; error?: string } {
  try {
    return { result: run() };
  } catch (caught) {
    if (caught instanceof InputError) return { error: caught.message };
    throw caught;
  }
}
