// Wraps the classical pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed:
// runMirror, runHill, runEnigma and breakVigenere stay the only places where the steps are made, and the
// pictures here are small pieces of those steps, enough to tell one step from the next.

import type { Trace, TraceStep } from '../../engine/trace';
import type { EnigmaStage, EnigmaStep, EnigmaTrace } from './enigma';
import { L } from './enigma';
import type { HillStep, HillTrace } from './hill';
import type { MirrorCipher, MirrorStep, MirrorTrace } from './mirror';
import type { AttackStep, AttackTrace } from './vigenereAttack';

const NAMES: Record<MirrorCipher, string> = { atbash: 'Atbash', rot13: 'ROT13' };

/* ---------- Atbash and ROT13 ---------- */

export type MirrorPicture = { kind: MirrorStep['kind'] | 'start' } & Pick<MirrorStep, 'pass' | 'index' | 'from' | 'to' | 'done1' | 'done2'>;
export type MirrorEvent = { type: MirrorStep['kind']; pass: 1 | 2; from: number; to: number };

export const MIRROR_START: MirrorPicture = { kind: 'start', pass: 1, index: -1, from: -1, to: -1, done1: 0, done2: 0 };

/** The part of a step the picture is drawn from. */
export const mirrorPicture = ({ kind, pass, index, from, to, done1, done2 }: MirrorStep): MirrorPicture => ({ kind, pass, index, from, to, done1, done2 });

export function mirrorTrace(id: string, trace: MirrorTrace): Trace<{ cipher: MirrorCipher; text: string }, MirrorPicture, MirrorEvent> {
  const total = trace.input.length;
  const name = NAMES[trace.cipher];
  const steps = trace.steps.map((step, i): TraceStep<MirrorPicture, MirrorEvent> => {
    const next = trace.steps[i + 1];
    const where =
      step.kind === 'letter'
        ? `${step.pass === 1 ? 'First' : 'Second'} pass, letter ${step.index + 1} of ${total}: `
        : step.kind === 'again'
          ? 'First pass done: '
          : 'Both passes done: ';
    return {
      index: i + 1,
      event: { type: step.kind, pass: step.pass, from: step.from, to: step.to },
      change: mirrorPicture(step),
      counters: { firstPass: step.done1, secondPass: step.done2 },
      explain: {
        what: step.note,
        next: next
          ? next.kind === 'again'
            ? 'Next, the ciphertext goes through the same cipher again.'
            : next.kind === 'done'
              ? 'Next, compare the result with the message.'
              : `Next, letter ${next.index + 1} of the ${next.pass === 1 ? 'first' : 'second'} pass.`
          : undefined,
      },
      a11y: where + step.note,
      phase: `pass ${step.pass}`,
    };
  });
  return {
    id,
    version: 1,
    input: { cipher: trace.cipher, text: trace.input },
    initial: MIRROR_START,
    steps,
    result: {
      summary: `${name} turns ${trace.input} into ${trace.output}, and running it again gives ${trace.back} back.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

/* ---------- Hill cipher ---------- */

export type HillPicture = { kind: HillStep['kind'] | 'start' } & Pick<HillStep, 'cofactorsKnown' | 'inverseKnown' | 'block' | 'rowsDone'>;
export type HillEvent = { type: HillStep['kind']; at?: [number, number]; block: number; row: number };

export const HILL_START: HillPicture = { kind: 'start', cofactorsKnown: 0, inverseKnown: false, block: -1, rowsDone: 0 };

export const hillPicture = ({ kind, cofactorsKnown, inverseKnown, block, rowsDone }: HillStep): HillPicture => ({
  kind,
  cofactorsKnown,
  inverseKnown,
  block,
  rowsDone,
});

/** What the coming step will do, from that step's own fields. */
function hillNext(next: HillStep): string {
  switch (next.kind) {
    case 'det-inverse':
      return 'Next, check that the determinant has an inverse modulo 26.';
    case 'stuck':
      return 'Next, see what goes wrong with a key that cannot be undone.';
    case 'cofactor':
      return `Next, work out cofactor ${next.cofactorsKnown} of the key.`;
    case 'inverse':
      return 'Next, build the inverse key from the cofactors.';
    case 'split':
      return 'Next, cut the message into blocks.';
    case 'block':
      return `Next, block ${next.block + 1}.`;
    case 'row':
      return `Next, row ${next.rowsDone} of block ${next.block + 1}.`;
    default:
      return 'Next, join the blocks.';
  }
}

export function hillTrace(id: string, trace: HillTrace): Trace<{ mode: HillTrace['mode']; size: number; text: string }, HillPicture, HillEvent> {
  const steps = trace.steps.map((step, i): TraceStep<HillPicture, HillEvent> => {
    const letters = step.block < 0 ? 0 : step.block * trace.size + step.rowsDone;
    const next = trace.steps[i + 1];
    return {
      index: i + 1,
      event: { type: step.kind, at: step.at, block: step.block, row: step.rowsDone },
      change: hillPicture(step),
      counters: { cofactors: step.cofactorsKnown, letters },
      explain: {
        what: step.note,
        why: step.error ? 'A key matrix can only be undone when its determinant has an inverse modulo 26.' : undefined,
        next: next ? hillNext(next) : undefined,
      },
      a11y: `Step ${i + 1} of ${trace.steps.length}: ${step.note}`,
    };
  });
  const answer = trace.mode === 'decrypt' ? 'plaintext' : 'ciphertext';
  return {
    id,
    version: 1,
    input: { mode: trace.mode, size: trace.size, text: trace.input },
    initial: HILL_START,
    steps,
    result: {
      summary:
        trace.inverse === null
          ? `The key's determinant is ${trace.detMod} modulo 26, which has no inverse, so this key cannot be used.`
          : `The ${answer} is ${trace.output}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

/* ---------- Enigma ---------- */

export type EnigmaPicture = { kind: EnigmaStage | 'start'; press: number; lit: number };
export type EnigmaEvent = { type: EnigmaStage; key: string; lamp: string };

export const ENIGMA_START: EnigmaPicture = { kind: 'start', press: -1, lit: 0 };

export const enigmaPicture = ({ kind, press, lit }: EnigmaStep): EnigmaPicture => ({ kind, press, lit });

const ENIGMA_STAGE: Record<EnigmaStage, string> = {
  turn: 'the rotors turn',
  in: 'the current goes in',
  reflect: 'the reflector',
  out: 'the current comes back',
};

export function enigmaTrace(id: string, trace: EnigmaTrace): Trace<{ text: string }, EnigmaPicture, EnigmaEvent> {
  const total = trace.input.length;
  let middle = 0;
  let left = 0;
  const steps = trace.steps.map((step, i): TraceStep<EnigmaPicture, EnigmaEvent> => {
    const press = trace.presses[step.press];
    // The rotors turn in the first step of each key press, so that is when the totals go up.
    if (step.kind === 'turn') {
      if (press.turned[1]) middle++;
      if (press.turned[0]) left++;
    }
    const next = trace.steps[i + 1];
    return {
      index: i + 1,
      event: { type: step.kind, key: L(press.key), lamp: L(press.lamp) },
      change: enigmaPicture(step),
      counters: { lamps: step.lit, middleTurns: middle, leftTurns: left },
      explain: {
        what: step.note,
        next: next ? (next.kind === 'turn' ? `Next, key ${L(trace.presses[next.press].key)} goes down.` : `Next, ${ENIGMA_STAGE[next.kind]}.`) : undefined,
      },
      a11y: `Key press ${step.press + 1} of ${total}, ${ENIGMA_STAGE[step.kind]}: ${step.note}`,
      phase: step.kind,
    };
  });
  return {
    id,
    version: 1,
    input: { text: trace.input },
    initial: ENIGMA_START,
    steps,
    result: { summary: `With these settings, ${trace.input} becomes ${trace.output}.`, stats: steps.at(-1)!.counters },
  };
}

/* ---------- Breaking Vigenère ---------- */

export type AttackPicture = { kind: AttackStep['kind'] | 'start' } & Pick<AttackStep, 'repeatsShown' | 'votesShown' | 'icShown' | 'lengthKnown' | 'columnsSolved'>;
export type AttackEvent = { type: AttackStep['kind']; at?: number };

export const ATTACK_START: AttackPicture = { kind: 'start', repeatsShown: 0, votesShown: false, icShown: 0, lengthKnown: false, columnsSolved: 0 };

export const attackPicture = ({ kind, repeatsShown, votesShown, icShown, lengthKnown, columnsSolved }: AttackStep): AttackPicture => ({
  kind,
  repeatsShown,
  votesShown,
  icShown,
  lengthKnown,
  columnsSolved,
});

const ATTACK_STAGE: Record<AttackStep['kind'], string> = {
  repeat: 'Repeats',
  'no-repeats': 'Repeats',
  votes: 'Repeats',
  ic: 'Index of coincidence',
  length: 'Key length',
  column: 'Letter counts',
  done: 'Result',
};

/** What the coming step will do, from that step's own fields. */
function attackNext(next: AttackStep): string {
  switch (next.kind) {
    case 'repeat':
      return 'Next, the next repeated sequence.';
    case 'no-repeats':
      return 'Next, look for repeated sequences.';
    case 'votes':
      return 'Next, count which key lengths the distances point to.';
    case 'ic':
      return next.at === 1
        ? 'Next, measure the index of coincidence of the whole text as one column.'
        : `Next, measure the index of coincidence with the text cut into ${next.at} columns.`;
    case 'length':
      return 'Next, choose the key length.';
    case 'column':
      return `Next, solve column ${(next.at ?? 0) + 1} by counting its letters.`;
    default:
      return 'Next, join the key letters and decrypt.';
  }
}

export function attackTrace(id: string, trace: AttackTrace): Trace<{ letters: number }, AttackPicture, AttackEvent> {
  const steps = trace.steps.map((step, i): TraceStep<AttackPicture, AttackEvent> => ({
    index: i + 1,
    event: { type: step.kind, at: step.at ?? step.repeat },
    change: attackPicture(step),
    counters: { repeats: step.repeatsShown, lengthsTried: step.icShown, columns: step.columnsSolved },
    explain: { what: step.note, next: trace.steps[i + 1] ? attackNext(trace.steps[i + 1]) : undefined },
    a11y: `${ATTACK_STAGE[step.kind]}: ${step.note}`,
    phase: ATTACK_STAGE[step.kind],
  }));
  return {
    id,
    version: 1,
    input: { letters: trace.text.length },
    initial: ATTACK_START,
    steps,
    result: {
      summary: trace.looksEnglish
        ? `The attack finds the key ${trace.key}, and the message starts "${trace.plaintext.slice(0, 28)}".`
        : `The best guess for the key is ${trace.key}, but the decrypted text does not look like English, so the attack has probably failed.`,
      stats: steps.at(-1)!.counters,
    },
  };
}
