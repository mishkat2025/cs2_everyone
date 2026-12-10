// HMAC-SHA-256 with its working shown: the key padded to a block, the two
// XORs, the inner hash and the outer hash, and then the receiver doing the
// same sums on what arrived and comparing the tags.
//
// No React here. The answer is checked against RFC 4231 and against the plain
// hmac helper in lib/hash.ts.

import { concat, sha256, toHex, utf8 } from '../../lib/hash';
import { byteHex, bytesWord } from './sha';

export const BLOCK = 64;
export const IPAD = 0x36;
export const OPAD = 0x5c;
export const MAX_KEY_BYTES = 96;
export const MAX_MESSAGE_BYTES = 48;

export const hmacPseudocode = [
  'if the key is longer than 64 bytes: key = SHA-256(key)',
  'block = key, then zero bytes up to 64 bytes',
  'inner pad = block XOR 36 (every byte)',
  'inner hash = SHA-256(inner pad + message)',
  'outer pad = block XOR 5c (every byte)',
  'tag = SHA-256(outer pad + inner hash)',
  'receiver: work out the tag again and compare',
];

/** The values HMAC passes through on the way to a tag. */
export interface HmacWorking {
  key: Uint8Array;
  /** True when the key was longer than a block and had to be hashed first. */
  keyHashed: boolean;
  /** How many bytes at the start of the block come from the key. The rest are zeros. */
  keyBytes: number;
  /** The key filled out to 64 bytes. */
  block: Uint8Array;
  innerPad: Uint8Array;
  outerPad: Uint8Array;
  message: Uint8Array;
  innerHash: Uint8Array;
  tag: Uint8Array;
}

/** HMAC-SHA-256 of a message, keeping every value on the way. */
export function hmacWorking(key: Uint8Array, message: Uint8Array): HmacWorking {
  const keyHashed = key.length > BLOCK;
  const short = keyHashed ? sha256(key) : key;
  const block = new Uint8Array(BLOCK);
  block.set(short);
  const innerPad = block.map((byte) => byte ^ IPAD);
  const outerPad = block.map((byte) => byte ^ OPAD);
  const innerHash = sha256(concat(innerPad, message));
  const tag = sha256(concat(outerPad, innerHash));
  return { key, keyHashed, keyBytes: short.length, block, innerPad, outerPad, message, innerHash, tag };
}

export type HmacStepKind =
  | 'key'
  | 'pad'
  | 'ipad'
  | 'inner-input'
  | 'inner-hash'
  | 'opad'
  | 'outer-input'
  | 'tag'
  | 'send'
  | 'recompute'
  | 'compare';

export interface HmacStep {
  kind: HmacStepKind;
  /** Line of hmacPseudocode this step belongs to. */
  line: number;
  note: string;
  /** For the XOR steps: which row of 16 bytes is being worked on (0 to 3). */
  row?: number;
}

/** What goes wrong between sender and receiver, if anything. */
export type Mishap = 'none' | 'tamper' | 'wrong-key';

export interface HmacInput {
  key: string;
  message: string;
  mishap: Mishap;
  /** The message that arrives when mishap is 'tamper'. */
  tampered: string;
  /** The key the receiver holds when mishap is 'wrong-key'. */
  otherKey: string;
}

export interface HmacRun {
  sender: HmacWorking;
  receiver: HmacWorking;
  /** The text the receiver sees, and whether it is what was sent. */
  receivedText: string;
  messageChanged: boolean;
  keysDiffer: boolean;
  /** For each of the 32 tag bytes: does the receiver's tag agree with the one that was sent? */
  matches: boolean[];
  valid: boolean;
  steps: HmacStep[];
}

const quote = (text: string) => `"${text}"`;
const short = (bytes: Uint8Array) => `${toHex(bytes.subarray(0, 4))}...`;

function checkLength(name: string, text: string, max: number): string | undefined {
  if (text.length === 0) return `${name} is empty. Type at least one character.`;
  const length = utf8(text).length;
  if (length > max) return `${name} is ${length} bytes long. Keep it to ${max} bytes or fewer so the picture fits.`;
  return undefined;
}

/** Runs the sender and the receiver and writes down every step. Bad input comes back as an error message. */
export function runHmac(input: HmacInput): { run: HmacRun; error?: undefined } | { run?: undefined; error: string } {
  const problem =
    checkLength('The key', input.key, MAX_KEY_BYTES) ??
    checkLength('The message', input.message, MAX_MESSAGE_BYTES) ??
    (input.mishap === 'tamper' ? checkLength('The changed message', input.tampered, MAX_MESSAGE_BYTES) : undefined) ??
    (input.mishap === 'wrong-key' ? checkLength("The receiver's key", input.otherKey, MAX_KEY_BYTES) : undefined);
  if (problem) return { error: problem };

  const receivedText = input.mishap === 'tamper' ? input.tampered : input.message;
  const receiverKey = input.mishap === 'wrong-key' ? input.otherKey : input.key;
  const sender = hmacWorking(utf8(input.key), utf8(input.message));
  const receiver = hmacWorking(utf8(receiverKey), utf8(receivedText));
  const messageChanged = receivedText !== input.message;
  const keysDiffer = receiverKey !== input.key;
  const matches = [...sender.tag].map((byte, i) => byte === receiver.tag[i]);
  const valid = matches.every(Boolean);

  const steps: HmacStep[] = [];
  const { key, block, innerPad, outerPad, message } = sender;

  steps.push(
    sender.keyHashed
      ? {
          kind: 'key',
          line: 0,
          note: `The key is ${bytesWord(key.length)} long, more than one 64-byte block. It is replaced by its SHA-256 hash, which is 32 bytes and starts ${short(sender.block)}`,
        }
      : {
          kind: 'key',
          line: 0,
          note: `The key ${quote(input.key)} is ${bytesWord(key.length)}, written here in hex: the first byte is ${byteHex(key[0])}. It fits in one 64-byte block, so it is used as it is.`,
        },
  );

  const zeros = BLOCK - sender.keyBytes;
  steps.push({
    kind: 'pad',
    line: 1,
    note:
      zeros === 0
        ? 'The key already fills a whole block of 64 bytes, the size SHA-256 works on, so no zeros are added.'
        : `${zeros} zero ${zeros === 1 ? 'byte is' : 'bytes are'} added after the key to fill one block of 64 bytes, the size SHA-256 works on.`,
  });

  // The XOR is shown a row of 16 bytes at a time, with the row's first byte worked out in the note.
  const xorRows = (kind: 'ipad' | 'opad', pad: number, result: Uint8Array, line: number) => {
    for (let row = 0; row < 4; row++) {
      const at = row * 16;
      const first = `${byteHex(block[at])} XOR ${byteHex(pad)} = ${byteHex(result[at])}`;
      steps.push({
        kind,
        line,
        row,
        note:
          row === 0
            ? `Every byte of the block is XORed with ${byteHex(pad)}: a bit flips wherever ${byteHex(pad)} has a 1. Bytes 0 to 15 first: ${first}, and so on.`
            : `Bytes ${at} to ${at + 15}: ${first}, and so on.${block[at] === 0 ? ` A zero byte simply turns into ${byteHex(pad)}.` : ''}`,
      });
    }
  };

  xorRows('ipad', IPAD, innerPad, 2);
  steps.push({
    kind: 'inner-input',
    line: 3,
    note: `The message ${quote(input.message)}, ${bytesWord(message.length)}, is placed straight after the inner pad. Together they are ${BLOCK + message.length} bytes.`,
  });
  steps.push({
    kind: 'inner-hash',
    line: 3,
    note: `SHA-256 of those ${BLOCK + message.length} bytes is the inner hash, ${short(sender.innerHash)} It depends on the key and on every byte of the message.`,
  });

  xorRows('opad', OPAD, outerPad, 4);
  steps.push({
    kind: 'outer-input',
    line: 5,
    note: 'The 32-byte inner hash is placed after the outer pad: 96 bytes. The message itself is not hashed a second time.',
  });
  steps.push({
    kind: 'tag',
    line: 5,
    note: `SHA-256 of those 96 bytes is the tag, ${short(sender.tag)} Only someone who holds the key can work it out.`,
  });

  steps.push({
    kind: 'send',
    line: 6,
    note: messageChanged
      ? `The message and the tag are sent. On the way someone changes the message to ${quote(receivedText)}. They do not have the key, so they cannot make a new tag and the old one travels on.`
      : 'The message and the tag are sent together. Nothing is changed on the way.',
  });
  steps.push({
    kind: 'recompute',
    line: 6,
    note: `The receiver runs the same steps on the message that arrived, with ${keysDiffer ? `its own key ${quote(receiverKey)}` : 'the same key'}. Its tag starts ${short(receiver.tag)}`,
  });

  const wrong = matches.filter((same) => !same).length;
  const reason =
    messageChanged && keysDiffer
      ? 'The message was changed and the keys differ.'
      : messageChanged
        ? 'The message is not the one the tag was made for.'
        : 'The receiver does not hold the key the tag was made with.';
  steps.push({
    kind: 'compare',
    line: 6,
    note: valid
      ? 'All 32 bytes of the two tags are equal. The message is genuine: it came from someone who holds the key and it was not changed on the way.'
      : `The two tags differ in ${wrong} of 32 bytes, so the receiver rejects the message. ${reason}`,
  });

  return { run: { sender, receiver, receivedText, messageChanged, keysDiffer, matches, valid, steps } };
}

/** The eight bits of a byte, most significant first. */
export const bits = (byte: number): number[] => Array.from({ length: 8 }, (_, i) => (byte >> (7 - i)) & 1);
