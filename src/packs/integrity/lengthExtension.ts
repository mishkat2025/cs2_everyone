// The length extension attack on tags made as SHA-256(secret + message).
// SHA-256 hands back its whole working state as the hash, so anyone who sees
// a tag can load that state back in and carry on hashing. Knowing only the
// length of the secret, the attacker makes a valid tag for
// message + padding + extra. Against HMAC the same trick fails, because the
// tag is the end of a second, outer hash whose input the attacker cannot extend
// into the message. No React here.

import { concat, hmacSha256, sha256, toHex, utf8 } from '../../lib/hash';
import { BLOCK, OPAD } from './hmac';
import { START_STATE, absorb, bytesToWords, padding, wordHex, wordsToBytes } from './sha';

export const MAX_SECRET_BYTES = 32;
export const MAX_MESSAGE_BYTES = 64;
export const MAX_EXTRA_BYTES = 40;

export const extensionPseudocode = [
  'server: tag = SHA-256(secret + message), sent with the message',
  'SHA-256 pads its input: 80, zeros, then the length in bits',
  'each 64-byte block is mixed into the state; the final state is the hash',
  'attacker: state = the tag, read back as 8 words',
  'pad = the padding for (secret length + message length) bytes',
  'forged message = message + pad + extra',
  'mix extra + its own padding into state, as if hashing had never stopped',
  'forged tag = state; send it with the forged message',
  'server: accept if SHA-256(secret + forged message) = forged tag',
];

/** The same lines when the server uses HMAC: only how it makes and checks tags changes. */
export const extensionPseudocodeHmac = extensionPseudocode.map((line, i) =>
  i === 0
    ? 'server: tag = HMAC(secret, message), the end of an outer SHA-256'
    : i === 8
      ? 'server: accept if HMAC(secret, forged message) = forged tag'
      : line,
);

/** What a byte in the picture is, which decides its colour. */
export type ByteKind = 'secret' | 'message' | 'pad' | 'keypad' | 'inner' | 'extra' | 'pad2';

export interface Block {
  bytes: Uint8Array;
  kinds: ByteKind[];
}

export type Mode = 'plain' | 'hmac';

export interface ExtensionInput {
  mode: Mode;
  secret: string;
  message: string;
  extra: string;
  /** The length of the secret as the attacker believes it to be. */
  guess: number;
}

export type ExtensionStepKind = 'secret' | 'pad' | 'block' | 'publish' | 'state' | 'guess-pad' | 'forge' | 'resume' | 'forged-tag' | 'check';

export interface ExtensionStep {
  kind: ExtensionStepKind;
  line: number;
  note: string;
  /** For 'block' steps: which block of the server's input was just mixed in. */
  block?: number;
}

export interface ExtensionRun {
  mode: Mode;
  secretLength: number;
  guess: number;
  /** How the server made the tag: the blocks it hashed, and the state before and after each (states[0] is the start). */
  blocks: Block[];
  states: number[][];
  tag: Uint8Array;
  /** The padding the attacker puts inside the forged message. */
  pad: Uint8Array;
  forged: Uint8Array;
  forgedKinds: ByteKind[];
  /** The block the attacker mixes in: extra and fresh padding. */
  tail: Block;
  forgedTag: Uint8Array;
  /** What the server works out for the forged message. */
  serverTag: Uint8Array;
  matches: boolean[];
  accepted: boolean;
  steps: ExtensionStep[];
}

/** Cuts padded bytes into 64-byte blocks, keeping the kind of each byte. */
function toBlocks(bytes: Uint8Array, kinds: ByteKind[]): Block[] {
  const blocks: Block[] = [];
  for (let at = 0; at < bytes.length; at += 64) blocks.push({ bytes: bytes.subarray(at, at + 64), kinds: kinds.slice(at, at + 64) });
  return blocks;
}

const kindsOf = (kind: ByteKind, count: number): ByteKind[] => Array.from({ length: count }, () => kind);
const wordsText = (words: readonly number[]) => `${wordHex(words[0])} ${wordHex(words[1])} ...`;
const bytesText = (count: number) => `${count} ${count === 1 ? 'byte' : 'bytes'}`;

/** What the attacker builds from the message, the tag and a guessed secret length. Works for any tag. */
export function extend(tag: Uint8Array, guess: number, message: Uint8Array, extra: Uint8Array) {
  const pad = padding(guess + message.length);
  const forged = concat(message, pad, extra);
  const tailBytes = concat(extra, padding(guess + forged.length));
  const states = absorb(bytesToWords(tag), tailBytes);
  return { pad, forged, tailBytes, forgedTag: wordsToBytes(states[states.length - 1]) };
}

function check(name: string, text: string, max: number): string | undefined {
  if (text.length === 0) return `${name} is empty. Type at least one character.`;
  const length = utf8(text).length;
  if (length > max) return `${name} is ${length} bytes long. Keep it to ${max} bytes or fewer so the blocks fit on the page.`;
  return undefined;
}

/** Runs the server, the attacker and the server's check, and writes down every step. Bad input comes back as an error message. */
export function runExtension(input: ExtensionInput): { run: ExtensionRun; error?: undefined } | { run?: undefined; error: string } {
  const problem =
    check('The secret', input.secret, MAX_SECRET_BYTES) ??
    check('The message', input.message, MAX_MESSAGE_BYTES) ??
    check('The extra text', input.extra, MAX_EXTRA_BYTES);
  if (problem) return { error: problem };
  if (!Number.isInteger(input.guess) || input.guess < 1 || input.guess > 64) {
    return { error: "The attacker's guess of the secret length must be a whole number from 1 to 64." };
  }

  const secret = utf8(input.secret);
  const message = utf8(input.message);
  const extra = utf8(input.extra);
  const { mode, guess } = input;

  // How the server made the tag, block by block.
  let blocks: Block[];
  if (mode === 'plain') {
    const data = concat(secret, message);
    const pad = padding(data.length);
    blocks = toBlocks(concat(data, pad), [
      ...kindsOf('secret', secret.length),
      ...kindsOf('message', message.length),
      ...kindsOf('pad', pad.length),
    ]);
  } else {
    // HMAC's last step: SHA-256(key block XOR 5c + inner hash). The tag is the end of this hash.
    const keyBlock = new Uint8Array(BLOCK);
    keyBlock.set(secret.length > BLOCK ? sha256(secret) : secret);
    const outerPad = keyBlock.map((byte) => byte ^ OPAD);
    const innerKey = keyBlock.map((byte) => byte ^ 0x36);
    const innerHash = sha256(concat(innerKey, message));
    const pad = padding(BLOCK + 32);
    blocks = toBlocks(concat(outerPad, innerHash, pad), [...kindsOf('keypad', BLOCK), ...kindsOf('inner', 32), ...kindsOf('pad', pad.length)]);
  }
  const states = [[...START_STATE], ...absorb(START_STATE, concat(...blocks.map((block) => block.bytes)))];
  const tag = wordsToBytes(states[states.length - 1]);

  const { pad, forged, tailBytes, forgedTag } = extend(tag, guess, message, extra);
  const forgedKinds: ByteKind[] = [...kindsOf('message', message.length), ...kindsOf('pad', pad.length), ...kindsOf('extra', extra.length)];
  const tail: Block = { bytes: tailBytes, kinds: [...kindsOf('extra', extra.length), ...kindsOf('pad2', tailBytes.length - extra.length)] };

  const serverTag = mode === 'plain' ? sha256(concat(secret, forged)) : hmacSha256(secret, forged);
  const matches = [...forgedTag].map((byte, i) => byte === serverTag[i]);
  const accepted = matches.every(Boolean);

  const steps: ExtensionStep[] = [];
  const L = secret.length;
  const m = message.length;

  if (mode === 'plain') {
    steps.push({
      kind: 'secret',
      line: 0,
      note: `The server at api.example.com holds a secret of ${bytesText(L)}. It tags each message as SHA-256(secret + message), so that only it can make a tag. The secret goes first, then the ${bytesText(m)} of the message.`,
    });
    const padLength = blocks.length * 64 - L - m;
    steps.push({
      kind: 'pad',
      line: 1,
      note: `SHA-256 pads what it hashes: the byte 80, ${padLength - 9} zero bytes, then the length, ${(L + m) * 8} bits, as an 8-byte number. That makes ${blocks.length * 64} bytes: ${blocks.length} ${blocks.length === 1 ? 'block' : 'blocks'} of 64.`,
    });
  } else {
    steps.push({
      kind: 'secret',
      line: 0,
      note: `This time the server tags with HMAC. Its last step is an outer hash: SHA-256 of the key block XOR 5c, followed by the 32-byte inner hash of the message. The tag is where that outer hash stops.`,
    });
    steps.push({
      kind: 'pad',
      line: 1,
      note: 'The outer hash pads its 96 bytes: the byte 80, 23 zero bytes, then the length, 768 bits. That makes 2 blocks. The message itself is not in them, only its inner hash.',
    });
  }

  blocks.forEach((_, i) => {
    const last = i === blocks.length - 1;
    steps.push({
      kind: 'block',
      line: 2,
      block: i,
      note: last
        ? `Block ${i + 1} is mixed into the state, giving ${wordsText(states[i + 1])} That final state, written out as 32 bytes, is the tag. Nothing is added or hidden: the hash is the state.`
        : `Block ${i + 1} of ${blocks.length} is mixed into the eight state words, starting from SHA-256's fixed starting values. They become ${wordsText(states[i + 1])}`,
    });
  });

  steps.push({
    kind: 'publish',
    line: 0,
    note: `The message and its tag, ${toHex(tag.subarray(0, 4))}..., are sent in the open. An attacker sees both. The attacker does not know the secret but guesses that it is ${bytesText(guess)} long.`,
  });
  steps.push({
    kind: 'state',
    line: 3,
    note: `The attacker reads the tag back as eight 32-bit words: ${wordsText(bytesToWords(tag))} These are exactly the state SHA-256 was in when it stopped.`,
  });
  steps.push({
    kind: 'guess-pad',
    line: 4,
    note:
      mode === 'plain'
        ? `The attacker works out the padding SHA-256 added after ${guess} + ${m} = ${guess + m} bytes: 80, ${pad.length - 9} zero bytes and the length. Padding depends only on the length, so no secret is needed.`
        : `The attacker tries the same trick and works out padding for ${guess} + ${m} = ${guess + m} bytes: 80, ${pad.length - 9} zero bytes and the length. But the hash that made this tag ran over 96 other bytes, and the message was not among them.`,
  });
  steps.push({
    kind: 'forge',
    line: 5,
    note:
      `The forged message is the original message, then that padding, then the extra text "${input.extra}": ${bytesText(forged.length)}. ` +
      (mode === 'plain'
        ? "The padding bytes look like junk, but they line the blocks up with the server's."
        : "Against the weak tag this padding would line the blocks up with the server's. Here there is nothing to line up with."),
  });
  steps.push({
    kind: 'resume',
    line: 6,
    note: `From the tag's state, the attacker mixes in one more block: the extra text and fresh padding for a total of ${guess + forged.length} bytes. To SHA-256 it looks as if hashing never stopped.`,
  });
  steps.push({
    kind: 'forged-tag',
    line: 7,
    note: `The state that comes out, ${toHex(forgedTag.subarray(0, 4))}..., is the forged tag. The attacker sends it with the forged message.`,
  });

  const wrong = matches.filter((same) => !same).length;
  let verdict: string;
  if (accepted) {
    verdict = `The server works out SHA-256(secret + forged message). ${blocks.length === 1 ? 'Its first block is' : `Its first ${blocks.length} blocks are`} the same as before, so it reaches the old tag's state, then mixes in the attacker's block. The tags are equal: accepted, though the attacker never knew the secret.`;
  } else if (mode === 'hmac') {
    verdict = `The server works out the HMAC of the forged message: the whole message goes through a new inner hash, then a new outer hash. The attacker's continued state plays no part. The tags differ in ${wrong} of 32 bytes: rejected.`;
  } else {
    verdict = `The attacker built padding for a ${guess}-byte secret, but the secret is ${bytesText(L)}. The server's blocks fall differently, so the tags differ in ${wrong} of 32 bytes: rejected. The attacker can simply try every length from 1 to 64, though.`;
  }
  steps.push({ kind: 'check', line: 8, note: verdict });

  return {
    run: { mode, secretLength: L, guess, blocks, states, tag, pad, forged, forgedKinds, tail, forgedTag, serverTag, matches, accepted, steps },
  };
}
