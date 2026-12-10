// Atbash and ROT13: two ciphers that undo themselves. Atbash swaps each
// letter with its mirror image in the alphabet (a with z, b with y ...), and
// ROT13 moves each letter 13 places, which is half way round.
//
// No React here. `runMirror` returns the two passes letter by letter: the
// first pass makes the ciphertext, the second pass gives the message back.

import { letter, lettersOnly, mod, num } from '../../ciphers/util';

export type MirrorCipher = 'atbash' | 'rot13';

/** Longest message the page draws. */
export const MIRROR_MAX_LETTERS = 24;

export const MIRROR_PSEUDOCODE = [
  'for each letter of the message:',
  '  p = its place in the alphabet, a = 0 to z = 25',
  '  Atbash: c = 25 - p',
  '  ROT13: c = (p + 13) mod 26',
  '  write the letter at place c',
  'run the same steps on the result: the message comes back',
];

/** Where one letter goes: place p (0 to 25) to place c. */
export const mirrorOf = (cipher: MirrorCipher, p: number) => (cipher === 'atbash' ? 25 - p : mod(p + 13, 26));

/** The whole bottom strip: mapping[p] is the place that letter p is sent to. */
export const mirrorMapping = (cipher: MirrorCipher) => Array.from({ length: 26 }, (_, p) => mirrorOf(cipher, p));

/** Applies the cipher once. Only the letters a to z are kept. */
export const applyMirror = (cipher: MirrorCipher, text: string) =>
  lettersOnly(text)
    .split('')
    .map((ch) => letter(mirrorOf(cipher, num(ch))))
    .join('');

export interface MirrorStep {
  kind: 'letter' | 'again' | 'done';
  /** Line of MIRROR_PSEUDOCODE. */
  line: number;
  note: string;
  /** 1 while making the ciphertext, 2 while turning it back. */
  pass: 1 | 2;
  /** Position in the message of the letter just done, or -1. */
  index: number;
  /** Its place in the alphabet before and after. */
  from: number;
  to: number;
  /** How many letters of each pass are finished after this step. */
  done1: number;
  done2: number;
}

export interface MirrorTrace {
  cipher: MirrorCipher;
  /** The message: lowercase letters only. */
  input: string;
  /** After one pass, in capitals. */
  output: string;
  /** After two passes: the same as the input. */
  back: string;
  steps: MirrorStep[];
}

export function runMirror(text: string, cipher: MirrorCipher): { trace?: MirrorTrace; error?: string } {
  const input = lettersOnly(text);
  if (input.length === 0) return { error: 'Type a message with at least one letter.' };
  if (input.length > MIRROR_MAX_LETTERS) return { error: `Use at most ${MIRROR_MAX_LETTERS} letters so the whole message fits on the page.` };

  const output = applyMirror(cipher, input).toUpperCase();
  const back = applyMirror(cipher, output);
  const steps: MirrorStep[] = [];
  const line = cipher === 'atbash' ? 2 : 3;

  const working = (p: number, c: number) =>
    cipher === 'atbash' ? `25 − ${p} = ${c}` : p + 13 < 26 ? `${p} + 13 = ${c}` : `${p} + 13 = ${p + 13}, and ${p + 13} − 26 = ${c}`;

  input.split('').forEach((ch, i) => {
    const p = num(ch);
    const c = mirrorOf(cipher, p);
    steps.push({
      kind: 'letter',
      line,
      pass: 1,
      index: i,
      from: p,
      to: c,
      done1: i + 1,
      done2: 0,
      note: `${ch} is at place ${p}. ${working(p, c)}, and the letter at place ${c} is ${letter(c).toUpperCase()}.`,
    });
  });

  steps.push({
    kind: 'again',
    line: 5,
    pass: 2,
    index: -1,
    from: -1,
    to: -1,
    done1: input.length,
    done2: 0,
    note: `The ciphertext is ${output}. Now feed it through the very same cipher, with no change to the rule.`,
  });

  output.split('').forEach((ch, i) => {
    const p = num(ch);
    const c = mirrorOf(cipher, p);
    steps.push({
      kind: 'letter',
      line,
      pass: 2,
      index: i,
      from: p,
      to: c,
      done1: input.length,
      done2: i + 1,
      note: `${ch} is at place ${p}. ${working(p, c)}, the letter ${letter(c)}. That is the letter this position started with.`,
    });
  });

  steps.push({
    kind: 'done',
    line: 5,
    pass: 2,
    index: -1,
    from: -1,
    to: -1,
    done1: input.length,
    done2: input.length,
    note:
      cipher === 'atbash'
        ? `Two passes give "${back}" again. Mirroring a mirror image puts every letter back, so Atbash needs no separate decryption.`
        : `Two passes give "${back}" again. Two moves of 13 make 26, a full turn of the alphabet, so ROT13 needs no separate decryption.`,
  });

  return { trace: { cipher, input, output, back, steps } };
}

/** Shifting by k twice is one shift by 2k. Only k = 0 and k = 13 land back on the start. */
export const doubleShift = (k: number) => mod(2 * k, 26);
