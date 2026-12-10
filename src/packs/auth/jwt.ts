// JSON Web Tokens signed with HMAC-SHA256 (HS256, RFC 7515 and RFC 7519).
// No React here: verifying a token returns every step the server takes, so
// the page can show where a forged token is caught, or where it slips through.

import { base64, fromBase64, hmacSha256, utf8 } from '../../lib/hash';

/** The longest header or payload the page accepts, in characters. */
export const MAX_JSON_CHARS = 240;
/** The longest key the page accepts, in characters. */
export const MAX_KEY_CHARS = 64;

/** Text to Base64url: the web-safe alphabet with no "=" padding. */
export const encodePart = (text: string) => base64(utf8(text), true);

/** The signature of "header.payload" under a key: 32 bytes of HMAC-SHA256. */
export const signatureBytes = (key: Uint8Array, signingInput: string) => hmacSha256(key, utf8(signingInput));

/** Builds a signed token from the exact header and payload text. */
export function makeToken(headerText: string, payloadText: string, key: Uint8Array): string {
  const signingInput = `${encodePart(headerText)}.${encodePart(payloadText)}`;
  return `${signingInput}.${base64(signatureBytes(key, signingInput), true)}`;
}

const BASE64URL = /^[A-Za-z0-9_-]*$/;

/** Base64url to bytes, or undefined when the text is not Base64url at all. */
function decodeBytes(part: string): Uint8Array | undefined {
  if (!BASE64URL.test(part) || part.length % 4 === 1) return undefined;
  return fromBase64(part);
}

/** Base64url to a JSON object, with the text in between. */
function decodeJson(part: string): { text?: string; value?: Record<string, unknown> } {
  const bytes = decodeBytes(part);
  if (!bytes) return {};
  const text = new TextDecoder().decode(bytes);
  try {
    const value: unknown = JSON.parse(text);
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return { text };
    return { text, value: value as Record<string, unknown> };
  } catch {
    return { text };
  }
}

/** Is this text a JSON object? Used to check what the visitor typed. */
export function isJsonObject(text: string): boolean {
  try {
    const value: unknown = JSON.parse(text);
    return typeof value === 'object' && value !== null && !Array.isArray(value);
  } catch {
    return false;
  }
}

export interface JwtOptions {
  /** The key only the server knows. */
  key: Uint8Array;
  /** The mistake: treat a token that says "alg":"none" as needing no signature. */
  allowNone: boolean;
  /** Whether the server looks at the "exp" claim. Leaving this out is another mistake. */
  checkExpiry: boolean;
  /** The server's clock, in seconds since 1 January 1970. */
  now: number;
}

export type JwtPhase = 'encode' | 'sign' | 'return' | 'split' | 'header' | 'algorithm' | 'expected' | 'compare' | 'payload' | 'expiry' | 'verdict';

export interface JwtStep {
  phase: JwtPhase;
  note: string;
  /** The line of JWT_PSEUDOCODE this step belongs to. */
  line: number;
  /** Set on the step where the server turns the token away. */
  failed?: boolean;
}

export interface JwtTrace {
  token: string;
  /** The pieces between the dots. A good token has exactly three. */
  parts: string[];
  headerText?: string;
  header?: Record<string, unknown>;
  algorithm?: string;
  payloadText?: string;
  payload?: Record<string, unknown>;
  /** "header.payload": the bytes the signature is made from. */
  signingInput?: string;
  /** The signature the server works out with its key. */
  expected?: Uint8Array;
  /** The signature that came with the token. */
  sent?: Uint8Array;
  /** How many byte positions differ (a missing byte counts), and the first of them. */
  differing?: number;
  firstDifference?: number;
  /** True when the server went on without comparing signatures ("alg":"none"). */
  skippedSignature: boolean;
  /** True when the token carries an "exp" time that has passed on the server's clock. */
  expired: boolean;
  accepted: boolean;
  /** A few words for the verdict box. */
  reason: string;
  steps: JwtStep[];
}

export const JWT_PSEUDOCODE = [
  'sign(header, payload, key):',
  '  input = base64url(header) + "." + base64url(payload)',
  '  return input + "." + base64url(HMAC-SHA256(key, input))',
  'verify(token, key, now):',
  '  split the token at the dots: header, payload, signature',
  '  decode the header from Base64url and read "alg"',
  '  if alg is not HS256: reject',
  '  expected = HMAC-SHA256(key, header + "." + payload)',
  '  if expected and signature differ in any byte: reject',
  '  decode the payload from Base64url',
  '  if payload.exp is not in the future: reject',
  '  accept: the claims in the payload can be trusted',
];

/** Where the lines of verify() start in JWT_PSEUDOCODE. */
const VERIFY = 4;

const short = (text: string, length = 24) => (text.length > length ? `${text.slice(0, length)}...` : text);

/** The server's side: check a token and say what happened at every step. */
export function verifyToken(token: string, options: JwtOptions): JwtTrace {
  const parts = token.trim().split('.');
  const trace: JwtTrace = { token: token.trim(), parts, skippedSignature: false, expired: false, accepted: false, reason: '', steps: [] };
  const step = (phase: JwtPhase, line: number, note: string) => trace.steps.push({ phase, line: VERIFY + line, note });
  const reject = (phase: JwtPhase, line: number, reason: string, note: string): JwtTrace => {
    trace.steps.push({ phase, line: VERIFY + line, note, failed: true });
    trace.reason = reason;
    return trace;
  };

  if (parts.length !== 3) {
    return reject('split', 0, 'Not three parts', `A token has three parts with a dot between each. This one has ${parts.length}, so the server rejects it at once.`);
  }
  const [header64, payload64, signature64] = parts;
  step(
    'split',
    0,
    `The server cuts the token at its two dots. The header has ${header64.length} characters, the payload ${payload64.length} and the signature ${signature64.length}.`,
  );

  // The header says how the token claims to be signed.
  const header = decodeJson(header64);
  trace.headerText = header.text;
  if (!header.value) {
    return reject('header', 1, 'Unreadable header', 'The header does not decode to a JSON object, so the server rejects the token.');
  }
  trace.header = header.value;
  const algorithm = typeof header.value.alg === 'string' ? header.value.alg : undefined;
  trace.algorithm = algorithm;
  step(
    'header',
    1,
    `Base64url is only a way of writing bytes as letters: anyone can undo it. The header decodes to ${short(header.text ?? '', 60)} and says the algorithm is ${algorithm ?? 'missing'}.`,
  );

  if (algorithm !== undefined && algorithm.toLowerCase() === 'none') {
    if (!options.allowNone) {
      return reject(
        'algorithm',
        2,
        'Algorithm none refused',
        'The header says "none": no signature at all. This server only accepts HS256, the algorithm it signs with, so it rejects the token.',
      );
    }
    trace.skippedSignature = true;
    step(
      'algorithm',
      2,
      'The header says "none", and this server lets the token choose its own algorithm. It skips the signature check. Whoever wrote the token decided that for it.',
    );
  } else if (algorithm !== 'HS256') {
    return reject('algorithm', 2, 'Unknown algorithm', `This server signs with HS256 only. The header asks for ${algorithm ?? 'nothing'}, so the token is rejected.`);
  } else {
    step('algorithm', 2, 'The header asks for HS256, HMAC with SHA-256. That is the algorithm this server signs with, so it goes on.');

    const signingInput = `${header64}.${payload64}`;
    trace.signingInput = signingInput;
    const expected = signatureBytes(options.key, signingInput);
    trace.expected = expected;
    step(
      'expected',
      3,
      `The server takes the first two parts exactly as they arrived, dot included (${signingInput.length} characters), and runs HMAC-SHA256 over them with its own key. That gives the 32 bytes a real signature must have.`,
    );

    const sent = decodeBytes(signature64);
    trace.sent = sent ?? new Uint8Array(0);
    const length = Math.max(expected.length, trace.sent.length);
    let differing = 0;
    let first = -1;
    for (let i = 0; i < length; i++) {
      if (expected[i] !== trace.sent[i]) {
        differing++;
        if (first === -1) first = i;
      }
    }
    trace.differing = differing;
    trace.firstDifference = first;
    if (differing > 0) {
      const what =
        trace.sent.length === 0
          ? 'The token carries no signature at all.'
          : `${differing} of the 32 bytes differ, the first at position ${first}.`;
      return reject(
        'compare',
        4,
        'Signature does not match',
        `${what} Either the header or payload was changed after signing, or the token was signed with a different key. The server rejects it.`,
      );
    }
    step('compare', 4, 'All 32 bytes are the same. Only someone holding the key could have made this signature for exactly these bytes, so nothing has been changed.');
  }

  const payload = decodeJson(payload64);
  trace.payloadText = payload.text;
  if (!payload.value) {
    return reject('payload', 5, 'Unreadable payload', 'The payload does not decode to a JSON object, so the server rejects the token.');
  }
  trace.payload = payload.value;
  step(
    'payload',
    5,
    trace.skippedSignature
      ? `The payload decodes to ${short(payload.text ?? '', 70)}. Nothing has checked who wrote it.`
      : `Now the payload is worth reading. It decodes to ${short(payload.text ?? '', 70)}.`,
  );

  const exp = payload.value.exp;
  const now = options.now.toLocaleString('en-GB');
  if (typeof exp === 'number') {
    trace.expired = options.now >= exp;
    const when = exp.toLocaleString('en-GB');
    if (!options.checkExpiry) {
      step(
        'expiry',
        6,
        trace.expired
          ? `The token expired at ${when} and the clock reads ${now}, but this server never looks at exp. A stolen token works for ever.`
          : `This server never looks at exp. The token happens to be in date (${when} is after ${now}), but an old one would pass as well.`,
      );
    } else if (trace.expired) {
      return reject('expiry', 6, 'Expired', `The token expired at ${when} and the server's clock reads ${now}. The signature is fine, but the token is too old: rejected.`);
    } else {
      step('expiry', 6, `The token expires at ${when}. The server's clock reads ${now}, which is ${(exp - options.now).toLocaleString('en-GB')} seconds earlier, so it is still in date.`);
    }
  } else {
    step('expiry', 6, 'The payload has no exp claim, so this token never runs out. Real tokens should always carry one.');
  }

  trace.accepted = true;
  const who = typeof payload.value.sub === 'string' ? payload.value.sub : 'someone';
  const role = typeof payload.value.role === 'string' ? payload.value.role : undefined;
  trace.reason = role ? `${who}, role ${role}` : who;
  step('verdict', 7, `The server accepts the token and treats the request as coming from ${who}${role ? ` with the role ${role}` : ''}. It looks nothing up: the token is the proof.`);
  return trace;
}

export interface KeyGuess {
  word: string;
  /** The first four bytes of the signature this word would give. */
  start: Uint8Array;
  match: boolean;
}

/**
 * Tries a list of likely keys against one token, the way an attacker can on
 * their own machine: sign the first two parts with each word and see whether
 * the signature comes out the same.
 */
export function guessKey(token: string, words: string[]): KeyGuess[] {
  const parts = token.split('.');
  if (parts.length !== 3) return [];
  const signingInput = `${parts[0]}.${parts[1]}`;
  return words.map((word) => {
    const signature = signatureBytes(utf8(word), signingInput);
    return { word, start: signature.slice(0, 4), match: base64(signature, true) === parts[2] };
  });
}

/** Keys that turn up in tutorials and forgotten config files. */
export const COMMON_KEYS = [
  'password',
  '123456',
  'changeme',
  'admin',
  'jwt',
  'key',
  'qwerty',
  'letmein',
  'secret',
  'token',
  'test',
  'hunter2',
  'your-256-bit-secret',
  'supersecret',
  'shop',
  'example',
];

/* ---------- The whole story: issue a token, let someone change it, check it ---------- */

/** Which signature comes back with the token. */
export type SignatureMode = 'issued' | 'none' | 'resigned';

export interface JwtInput {
  /** What the server wrote when it issued the token. */
  issuedHeader: string;
  issuedPayload: string;
  /** The server's key, as text. */
  serverKey: string;
  /** The header and payload that come back, perhaps edited on the way. */
  sentHeader: string;
  sentPayload: string;
  /** The signature that comes back: the one issued, none at all, or a new one made with a guessed key. */
  signature: SignatureMode;
  guessKey: string;
  allowNone: boolean;
  checkExpiry: boolean;
  now: number;
}

export interface JwtRun {
  issuedToken: string;
  sentToken: string;
  /** Which of the three parts differ from the token the server issued. */
  changed: { header: boolean; payload: boolean; signature: boolean };
  /** True when the token that came back is exactly the one issued. */
  genuine: boolean;
  /** What a careful server would do: accept only the untouched token, and only while it is in date. */
  shouldAccept: boolean;
  /** The server's check of the token that came back. */
  check: JwtTrace;
  /** Three steps of issuing, then the steps of the check. */
  steps: JwtStep[];
}

const hexStart = (bytes: Uint8Array, count = 4) => [...bytes.slice(0, count)].map((byte) => byte.toString(16).padStart(2, '0')).join(' ');

/** Runs the story from the visitor's input. Bad input gives an error to show, never an exception. */
export function runJwt(input: JwtInput): { run: JwtRun } | { error: string } {
  const { serverKey, sentHeader, sentPayload, now } = input;
  if (serverKey.length === 0) return { error: "Type the server's key. Any text will do, for example f3Zk9-Qm2x-Lw7T-p0Ha." };
  if (serverKey.length > MAX_KEY_CHARS) return { error: `The key is too long. Keep it to ${MAX_KEY_CHARS} characters.` };
  if (!Number.isInteger(now) || now < 0 || now > 99_999_999_999) {
    return { error: "The server's clock must be a whole number of seconds, 0 or more. Try 1700000000." };
  }
  if (sentHeader.length > MAX_JSON_CHARS || sentPayload.length > MAX_JSON_CHARS) {
    return { error: `The header and the payload can each be up to ${MAX_JSON_CHARS} characters long.` };
  }
  if (!isJsonObject(sentHeader)) {
    return { error: 'The header is not a JSON object yet. Check the quotes, commas and brackets. Example: {"alg":"HS256","typ":"JWT"}' };
  }
  if (!isJsonObject(sentPayload)) {
    return { error: 'The payload is not a JSON object yet. Check the quotes, commas and brackets. Example: {"sub":"alice","role":"user"}' };
  }
  if (input.signature === 'resigned' && input.guessKey.length === 0) {
    return { error: 'Type the key the attacker signs with, for example secret.' };
  }
  if (input.guessKey.length > MAX_KEY_CHARS) return { error: `The guessed key is too long. Keep it to ${MAX_KEY_CHARS} characters.` };

  const key = utf8(serverKey);
  const issuedToken = makeToken(input.issuedHeader, input.issuedPayload, key);
  const [issuedHeader64, issuedPayload64, issuedSignature64] = issuedToken.split('.');

  const sentInput = `${encodePart(sentHeader)}.${encodePart(sentPayload)}`;
  const sentSignature =
    input.signature === 'issued'
      ? issuedSignature64
      : input.signature === 'none'
        ? ''
        : base64(signatureBytes(utf8(input.guessKey), sentInput), true);
  const sentToken = `${sentInput}.${sentSignature}`;
  const [sentHeader64, sentPayload64] = sentInput.split('.');

  const changed = {
    header: sentHeader64 !== issuedHeader64,
    payload: sentPayload64 !== issuedPayload64,
    signature: sentSignature !== issuedSignature64,
  };
  const genuine = sentToken === issuedToken;

  const options: JwtOptions = { key, allowNone: input.allowNone, checkExpiry: input.checkExpiry, now };
  const check = verifyToken(sentToken, options);

  // Is the issued token itself still in date? A careful server turns away an old token even when it is untouched.
  let issuedExpired = false;
  try {
    const exp = (JSON.parse(input.issuedPayload) as Record<string, unknown>).exp;
    issuedExpired = typeof exp === 'number' && now >= exp;
  } catch {
    // The issued payload comes from the page, not the visitor, so this does not happen.
  }
  const shouldAccept = genuine && !issuedExpired;

  const parts = [changed.header && 'header', changed.payload && 'payload', changed.signature && 'signature'].filter((part): part is string => Boolean(part));
  const steps: JwtStep[] = [
    {
      phase: 'encode',
      line: 1,
      note: `The server writes a header and a payload, and turns each into Base64url so that the token is safe to put in a web address. The header becomes ${issuedHeader64.length} characters and the payload ${issuedPayload64.length}. Nothing is hidden: Base64url is not encryption.`,
    },
    {
      phase: 'sign',
      line: 2,
      note: `It runs HMAC-SHA256 over those two parts with its secret key. The 32 bytes that come out start ${hexStart(signatureBytes(key, `${issuedHeader64}.${issuedPayload64}`))}. Written in Base64url they are the third part: the signature.`,
    },
    {
      phase: 'return',
      line: 3,
      note: genuine
        ? 'The server hands the token to the user and keeps no copy. Later the token comes back with a request, exactly as it was issued. The server still has to check it.'
        : `The server hands the token to the user and keeps no copy. Later a token comes back, but not the one it issued: the ${parts.join(' and the ')} ${parts.length === 1 ? 'has' : 'have'} been changed.`,
    },
    ...check.steps,
  ];

  return { run: { issuedToken, sentToken, changed, genuine, shouldAccept, check, steps } };
}
