// One-time codes (HOTP, RFC 4226, and TOTP, RFC 6238). No React here: the
// functions return every stage between the shared secret and the six digits,
// so the page can draw the actual bytes.

import { concat, sha1 } from '../../lib/hash';

const BASE32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

/** The longest secret the page accepts, in Base32 characters (40 bytes). */
export const MAX_SECRET_CHARS = 64;
/** The latest time the page accepts, in seconds. Far beyond any real clock, and still exact as a number. */
export const MAX_TIME = 99_999_999_999;

export const hex2 = (byte: number) => byte.toString(16).padStart(2, '0');

/**
 * Turns a Base32 secret (the letters A to Z and the digits 2 to 7) into bytes.
 * Spaces, dashes and the "=" padding are ignored, and small letters are accepted.
 */
export function decodeBase32(text: string): { bytes: Uint8Array; clean: string } | { error: string } {
  const clean = text.replace(/[\s-]/g, '').replace(/=+$/, '').toUpperCase();
  if (clean.length === 0) return { error: 'Type a secret in Base32, for example JBSWY3DPEHPK3PXP.' };
  const bad = [...clean].find((char) => !BASE32.includes(char));
  if (bad !== undefined) {
    return { error: `"${bad}" is not a Base32 character. Use only the letters A to Z and the digits 2 to 7.` };
  }
  if (clean.length < 8) return { error: 'The secret is too short. Type at least 8 Base32 characters (5 bytes).' };
  if (clean.length > MAX_SECRET_CHARS) return { error: `The secret is too long. Keep it to ${MAX_SECRET_CHARS} characters.` };

  // Every character carries 5 bits. Collect them and cut a byte off each time 8 are ready.
  const bytes: number[] = [];
  let bits = 0;
  let held = 0;
  for (const char of clean) {
    bits = ((bits << 5) | BASE32.indexOf(char)) & 0xfff;
    held += 5;
    if (held >= 8) {
      held -= 8;
      bytes.push((bits >> held) & 0xff);
    }
  }
  return { bytes: new Uint8Array(bytes), clean };
}

/** The other direction, used by the tests and to make presets. */
export function encodeBase32(bytes: Uint8Array): string {
  let out = '';
  let bits = 0;
  let held = 0;
  for (const byte of bytes) {
    bits = ((bits << 8) | byte) & 0xffff;
    held += 8;
    while (held >= 5) {
      held -= 5;
      out += BASE32[(bits >> held) & 31];
    }
  }
  if (held > 0) out += BASE32[(bits << (5 - held)) & 31];
  return out;
}

/** A counter as 8 bytes, biggest byte first. Works beyond 32 bits because it avoids the bit operators. */
export function counterBytes(counter: number): Uint8Array {
  const out = new Uint8Array(8);
  let rest = counter;
  for (let i = 7; i >= 0; i--) {
    out[i] = rest % 256;
    rest = Math.floor(rest / 256);
  }
  return out;
}

/** Everything HOTP works out on the way from a key and a counter to a code. */
export interface HotpWorking {
  key: Uint8Array;
  counter: number;
  /** The counter as 8 bytes: the message that goes into HMAC. */
  message: Uint8Array;
  /** SHA-1 of (key xor 0x36...) followed by the message: the first half of HMAC. */
  inner: Uint8Array;
  /** SHA-1 of (key xor 0x5c...) followed by the inner hash: the 20 bytes of HMAC-SHA1. */
  mac: Uint8Array;
  /** The low four bits of the last byte: where to cut the four bytes from. */
  offset: number;
  four: Uint8Array;
  /** The four bytes as one 32-bit number, before the top bit is cleared. */
  raw: number;
  /** The same with the top bit cleared: at most 2,147,483,647. */
  number: number;
  digits: number;
  code: string;
}

/** HOTP (RFC 4226): a code from a key and a counter. */
export function hotp(key: Uint8Array, counter: number, digits = 6): HotpWorking {
  const message = counterBytes(counter);

  // HMAC written out, so that the inner hash can be shown as well.
  const block = new Uint8Array(64);
  block.set(key.length > 64 ? sha1(key) : key);
  const inner = sha1(concat(block.map((byte) => byte ^ 0x36), message));
  const mac = sha1(concat(block.map((byte) => byte ^ 0x5c), inner));

  const offset = mac[19] & 0x0f;
  const four = mac.slice(offset, offset + 4);
  const raw = four[0] * 2 ** 24 + four[1] * 2 ** 16 + four[2] * 2 ** 8 + four[3];
  const number = raw % 2 ** 31;
  const code = String(number % 10 ** digits).padStart(digits, '0');
  return { key, counter, message, inner, mac, offset, four, raw, number, digits, code };
}

/** The code an authenticator app shows at a given time. */
export function totpCode(key: Uint8Array, time: number, period = 30, digits = 6): string {
  return hotp(key, Math.floor(time / period), digits).code;
}

/** How far the picture has got. Each step of the trace reaches one more stage. */
export type TotpStage = 'key' | 'counter' | 'message' | 'inner' | 'mac' | 'offset' | 'four' | 'number' | 'code' | 'check';

export const TOTP_STAGES: TotpStage[] = ['key', 'counter', 'message', 'inner', 'mac', 'offset', 'four', 'number', 'code', 'check'];

export interface TotpStep {
  stage: TotpStage;
  note: string;
  /** The line of TOTP_PSEUDOCODE this step belongs to. */
  line: number;
}

export interface TotpTrace extends HotpWorking {
  /** The secret as typed, tidied up: capitals, no spaces. */
  secret: string;
  time: number;
  period: number;
  /** Seconds since the current window began, and seconds until the code changes. */
  into: number;
  left: number;
  steps: TotpStep[];
}

export const TOTP_PSEUDOCODE = [
  'totp(key, time, digits):',
  '  counter = floor(time / 30)',
  '  message = counter written as 8 bytes, biggest first',
  '  mac = HMAC-SHA1(key, message)',
  '  offset = last byte of mac AND 0x0F',
  '  number = the 4 bytes at mac[offset], top bit cleared',
  '  code = number mod 10^digits, padded with zeros',
  '  return code',
];

const spaced = (bytes: Uint8Array) => [...bytes].map(hex2).join(' ');
const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

export interface TotpInput {
  secret: string;
  /** The clock, in whole seconds since 1 January 1970. */
  time: number;
  digits: number;
  period: number;
}

/** The whole run: the working plus one note per stage. Bad input gives an error to show, never an exception. */
export function runTotp(input: TotpInput): { trace: TotpTrace } | { error: string } {
  const decoded = decodeBase32(input.secret);
  if ('error' in decoded) return decoded;
  const { time, digits, period } = input;
  if (!Number.isInteger(time) || time < 0) return { error: 'The time must be a whole number of seconds, 0 or more. Try 59.' };
  if (time > MAX_TIME) return { error: `The time is too large. Keep it under ${MAX_TIME.toLocaleString('en-GB')} seconds.` };
  if (digits !== 6 && digits !== 8) return { error: 'A code has 6 or 8 digits.' };
  if (!Number.isInteger(period) || period < 10 || period > 120) return { error: 'The time step must be between 10 and 120 seconds.' };

  const counter = Math.floor(time / period);
  const working = hotp(decoded.bytes, counter, digits);
  const { key, message, inner, mac, offset, four, raw, number, code } = working;
  const into = time % period;
  const left = period - into;
  const modulus = 10 ** digits;
  const topBitSet = raw !== number;
  const unpadded = String(number % modulus);

  const steps: TotpStep[] = [
    {
      stage: 'key',
      line: 0,
      note: `Each Base32 character stands for 5 bits. The ${decoded.clean.length} characters of the secret give ${plural(key.length, 'byte')} of key: ${spaced(key.slice(0, 6))}${key.length > 6 ? ' ...' : ''}. The app and the server both hold this key.`,
    },
    {
      stage: 'counter',
      line: 1,
      note: `The clock reads ${time.toLocaleString('en-GB')} seconds. ${time.toLocaleString('en-GB')} / ${period} = ${counter.toLocaleString('en-GB')} remainder ${into}, so the counter is ${counter.toLocaleString('en-GB')}. It stays the same for the next ${plural(left, 'second')}.`,
    },
    {
      stage: 'message',
      line: 2,
      note: `The counter is written as 8 bytes with the biggest byte first: ${spaced(message)}. This is the message to be signed.`,
    },
    {
      stage: 'inner',
      line: 3,
      note: `HMAC hashes twice. First it mixes the key with the byte 0x36, puts the 8 counter bytes after it and takes SHA-1. That inner hash starts ${spaced(inner.slice(0, 4))} ...`,
    },
    {
      stage: 'mac',
      line: 3,
      note: `Then it mixes the key with the byte 0x5c, puts the inner hash after it and takes SHA-1 again. The result is the 20 bytes of HMAC-SHA1. Without the key nobody can work them out.`,
    },
    {
      stage: 'offset',
      line: 4,
      note: `Twenty bytes are too many to type, so the code is cut from them. The last byte is 0x${hex2(mac[19])}. Its low four bits are 0x${offset.toString(16)} = ${offset}: that is the offset.`,
    },
    {
      stage: 'four',
      line: 5,
      note: `Take four bytes starting at position ${offset}: ${spaced(four)}. Because the offset comes from the hash itself, an outsider cannot tell in advance which bytes will be used.`,
    },
    {
      stage: 'number',
      line: 5,
      note: topBitSet
        ? `Read the four bytes as one number and clear the top bit, so that no system can mistake it for a negative number: 0x${spaced(four).replace(/ /g, '')} becomes ${number.toLocaleString('en-GB')}.`
        : `Read the four bytes as one number: 0x${spaced(four).replace(/ /g, '')} = ${number.toLocaleString('en-GB')}. The top bit is cleared so that no system can mistake it for a negative number. Here it was already 0.`,
    },
    {
      stage: 'code',
      line: 6,
      note:
        unpadded.length < digits
          ? `${number.toLocaleString('en-GB')} mod ${modulus.toLocaleString('en-GB')} = ${unpadded}. That is shorter than ${digits} digits, so zeros are put in front: the code is ${code}.`
          : `${number.toLocaleString('en-GB')} mod ${modulus.toLocaleString('en-GB')} keeps the last ${digits} digits: the code is ${code}.`,
    },
    {
      stage: 'check',
      line: 7,
      note: `The server holds the same key and reads the same clock, so it works out ${code} too and compares. In ${plural(left, 'second')} the counter becomes ${(counter + 1).toLocaleString('en-GB')} and this code stops working.`,
    },
  ];

  return { trace: { ...working, secret: decoded.clean, time, period, into, left, steps } };
}

/* ---------- Clocks that disagree ---------- */

export interface DriftWindow {
  counter: number;
  code: string;
  /** The server takes the code of this window. */
  accepted: boolean;
  /** The window the server's own clock is in. */
  server: boolean;
  /** The window the phone's clock is in. */
  phone: boolean;
}

export interface DriftCheck {
  serverCounter: number;
  phoneCounter: number;
  /** The code the phone shows. */
  phoneCode: string;
  /** The windows around the server's own, oldest first. */
  windows: DriftWindow[];
  accepted: boolean;
  /** How long one code stays usable, in seconds: every accepted window counts. */
  lifetime: number;
}

/**
 * A phone whose clock is `drift` seconds off shows the code of another
 * window. The server allows for that by also taking the codes of
 * `tolerance` windows either side of its own.
 */
export function checkDrift(key: Uint8Array, time: number, drift: number, tolerance: number, digits = 6, period = 30): DriftCheck {
  const serverCounter = Math.floor(time / period);
  const phoneCounter = Math.floor(Math.max(0, time + drift) / period);
  const phoneCode = hotp(key, phoneCounter, digits).code;
  const windows: DriftWindow[] = [];
  for (let counter = Math.max(0, serverCounter - 3); counter <= serverCounter + 3; counter++) {
    windows.push({
      counter,
      code: hotp(key, counter, digits).code,
      accepted: Math.abs(counter - serverCounter) <= tolerance,
      server: counter === serverCounter,
      phone: counter === phoneCounter,
    });
  }
  // The server never sees the phone's clock, only the code: it compares it with each code it would take.
  const accepted = windows.some((window) => window.accepted && window.code === phoneCode);
  return { serverCounter, phoneCounter, phoneCode, windows, accepted, lifetime: (2 * tolerance + 1) * period };
}
