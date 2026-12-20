// Wraps the encoding pack's steps in the shared trace shape (engine/trace.ts). Nothing is recomputed: each
// page's own run function stays the only place where its steps are made. The picture of a step is the step
// itself (its kind, where it is, and its counts), which is all the page reads to draw it. Every sentence is
// the step's own note, or is built from fields the run already holds.

import type { Trace, TraceStep } from '../../engine/trace';
import { bytesToText, type B64Step, type B64StepKind, type B64Trace } from './base64';
import type { LuhnStep, LuhnTrace, ParityStep, ParityStepKind, ParityTrace } from './checks';
import type { CrcStep, CrcStepKind, CrcTrace } from './crc';
import { ROLE, type HammingStep, type HammingStepKind, type HammingTrace } from './hamming';
import type { StegoStep, StegoStepKind, StegoTrace } from './stego';

/** Wraps a list of steps: one sentence per step from its note, and a short "next" from the next step's kind. */
function wrap<S extends { kind: K; note: string }, K extends string, E>(
  steps: S[],
  upNext: Record<K, string>,
  event: (step: S) => E,
  counters: (step: S, i: number) => Record<string, number>,
): TraceStep<S, E>[] {
  const total = steps.length;
  return steps.map((step, i) => {
    const following = steps[i + 1];
    return {
      index: i + 1,
      event: event(step),
      change: step,
      counters: counters(step, i),
      explain: { what: step.note, next: following ? `Next, ${upNext[following.kind]}.` : undefined },
      a11y: `Step ${i + 1} of ${total}: ${step.note}`,
      phase: step.kind,
    };
  });
}

/** Running count of the steps so far that are of one of the given kinds. */
function tally<S extends { kind: string }>(steps: S[], kinds: string[]): number[] {
  let count = 0;
  return steps.map((step) => (kinds.includes(step.kind) ? ++count : count));
}

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

// ---------------------------------------------------------------- Base64

export type B64Event = { type: B64StepKind; group: number; slot: number };
export type Base64Trace = Trace<{ mode: B64Trace['mode']; text: string; bytes: number[] }, B64Step, B64Event>;

const base64Next: Record<B64Trace['mode'], Record<B64StepKind, string>> = {
  encode: {
    take: 'the next bytes are taken',
    fill: 'zero bits fill the gap',
    lookup: 'the next six bits pick a character',
    equals: '= signs fill the group of four',
    value: 'the next character is turned into six bits',
    drop: 'the filler bits are thrown away',
    byte: 'the next eight bits make a byte',
    done: 'the encoding is finished',
  },
  decode: {
    take: 'the next four characters are taken',
    fill: 'zero bits fill the gap',
    lookup: 'the next six bits pick a character',
    equals: '= signs fill the group of four',
    value: 'the next character is turned into six bits',
    drop: 'the filler bits are thrown away',
    byte: 'the next eight bits make a byte',
    done: 'the decoding is finished',
  },
};

export function base64Trace(run: B64Trace): Base64Trace {
  const encoding = run.mode === 'encode';
  const steps = wrap(
    run.steps,
    base64Next[run.mode],
    (step) => ({ type: step.kind, group: step.group, slot: step.slot }),
    // `produced` counts characters written when encoding and bytes written when decoding.
    (step): Record<string, number> => (encoding ? { characters: step.produced } : { bytes: step.produced }),
  );
  const asText = bytesToText(run.bytes);
  const bytes = plural(run.bytes.length, 'byte');
  return {
    id: 'base64',
    version: 1,
    input: { mode: run.mode, text: run.text, bytes: run.bytes },
    initial: { kind: 'take', group: 0, slot: 0, produced: 0, line: -1, note: '' },
    steps,
    result: {
      summary: encoding
        ? `${asText === undefined ? `The ${bytes}` : `"${asText}", ${bytes},`} encode${run.bytes.length === 1 ? 's' : ''} to ${run.text}, ${plural(run.text.length, 'character')}. No key was used.`
        : `${run.text} decodes to ${bytes}${asText === undefined ? ', which are not readable text' : `, which read "${asText}"`}. No key was needed.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Steganography

export type StegoEvent = { type: StegoStepKind; at: number };
export type StegoTraceShape = Trace<{ message: string; bytes: number[] }, StegoStep, StegoEvent>;

const stegoNext: Record<StegoStepKind, string> = {
  prepare: 'the length goes in front of the message',
  write: 'the next bit goes into the lowest bit of the next colour value',
  written: 'every bit is in',
  length: 'the reader takes the length from the first eight colour values',
  read: 'the reader joins the next eight lowest bits into a letter',
  done: 'the reader has the whole message',
};

export function stegoTrace(run: StegoTrace): StegoTraceShape {
  // How many of the colour values written so far ended up different from the original picture.
  let changed = 0;
  const changedSoFar = run.steps.map((step) => {
    if (step.kind === 'write' && run.stego[step.at] !== run.cover[step.at]) changed++;
    return changed;
  });
  const steps = wrap(
    run.steps,
    stegoNext,
    (step) => ({ type: step.kind, at: step.at }),
    (step, i) => ({ bitsHidden: step.written, valuesChanged: changedSoFar[i], bytesRead: step.read }),
  );
  return {
    id: 'steganography',
    version: 1,
    input: { message: run.message, bytes: run.bytes },
    initial: { kind: 'prepare', written: 0, read: 0, at: -1, line: -1, note: '' },
    steps,
    result: {
      summary: `"${run.message}", with its length in front, went into the lowest bits of ${run.bits.length} colour values. ${run.changed} of them changed, each by 1, and the reader got "${run.recovered}" back without a key.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Parity

export type ParityEvent = { type: ParityStepKind; index: number };
export type ParityTraceShape = Trace<{ kind: ParityTrace['kind']; data: number[]; flips: number[] }, ParityStep, ParityEvent>;

const parityNext: Record<ParityStepKind, string> = {
  count: 'the sender reads the next bit',
  append: 'the parity bit goes on the end',
  transit: 'the nine bits cross the line',
  check: 'the receiver reads the next bit',
  verdict: 'the receiver decides',
};

export function parityTrace(run: ParityTrace): ParityTraceShape {
  const read = tally(run.steps, ['count', 'check']);
  const steps = wrap(
    run.steps,
    parityNext,
    (step) => ({ type: step.kind, index: step.index }),
    (_, i) => ({ bitsRead: read[i] }),
  );
  const sent = run.sent.join('');
  const got = run.received.join('');
  return {
    id: 'check-digits',
    version: 1,
    input: { kind: run.kind, data: run.data, flips: run.flips },
    initial: { kind: 'count', index: -1, ones: 0, line: -1, note: '' },
    steps,
    result: {
      summary: run.detected
        ? `${sent} was sent and ${got} arrived. The count of 1s is not ${run.kind}, so the receiver refuses the byte.`
        : run.damaged
          ? `${sent} was sent and ${got} arrived. The count of 1s is still ${run.kind}, so the receiver accepts the byte, wrongly.`
          : `${sent} was sent and arrived unchanged. The count of 1s is ${run.kind}, so the receiver accepts the byte.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Luhn

export type LuhnEvent = { type: LuhnStep['kind']; index: number };
export type LuhnTraceShape = Trace<{ sent: number[]; received: number[] }, LuhnStep, LuhnEvent>;

const luhnNext: Record<LuhnStep['kind'], string> = {
  digit: 'the next digit to the left is added',
  verdict: 'the sum is checked for a last digit of 0',
};

export function luhnTrace(run: LuhnTrace): LuhnTraceShape {
  const n = run.received.length;
  const steps = wrap(
    run.steps,
    luhnNext,
    (step) => ({ type: step.kind, index: step.index }),
    // The sum only grows, digit by digit from the right; the verdict keeps the total.
    (step) => (step.kind === 'digit' ? { digitsDone: n - step.index, sum: run.columns[step.index].sum } : { digitsDone: n, sum: run.sum }),
  );
  return {
    id: 'check-digits',
    version: 1,
    input: { sent: run.sent, received: run.received },
    initial: { kind: 'digit', index: -1, line: -1, note: '' },
    steps,
    result: {
      summary: `The Luhn sum of ${run.received.join('')} is ${run.sum}, so it ${run.valid ? 'passes' : 'fails'}.${
        run.changed.length > 0 ? ` It is not the number that was sent: ${plural(run.changed.length, 'digit')} changed on the way.` : ''
      }`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- CRC

export type CrcEvent = { type: CrcStepKind; side: CrcStep['side']; at: number };
export type CrcTraceShape = Trace<{ generator: string; message: number[]; flips: number[] }, CrcStep, CrcEvent>;

const crcNext: Record<CrcStepKind, string> = {
  start: 'zeros are written after the message',
  xor: 'the generator is XORed in',
  skip: 'the generator slides past a 0',
  remainder: 'the remainder is read off',
  append: 'the check value goes where the zeros were',
  transit: 'the bits cross the line',
  verdict: 'the receiver decides',
};

export function crcTrace(run: CrcTrace): CrcTraceShape {
  // The step's own `xors` starts again for the receiver, so the trace counts both sides together.
  const xors = tally(run.steps, ['xor']);
  const steps = wrap(
    run.steps,
    crcNext,
    (step) => ({ type: step.kind, side: step.side, at: step.at }),
    (_, i) => ({ xors: xors[i] }),
  );
  const check = run.check.join('');
  const syndrome = run.syndrome.join('');
  return {
    id: 'crc',
    version: 1,
    input: { generator: run.generator.bits.join(''), message: run.message, flips: run.flips },
    initial: { kind: 'start', side: 'send', at: -1, before: run.padded, after: run.padded, xors: 0, line: -1, note: '' },
    steps,
    result: {
      summary: `The check value is ${check}. The receiver's remainder is ${syndrome}, so ${
        run.detected ? 'it knows the bits were damaged' : run.damaged ? 'it accepts the bits, wrongly' : 'it accepts the bits, rightly'
      }.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

// ---------------------------------------------------------------- Hamming code

export type HammingEvent = { type: HammingStepKind; circle: number };
export type HammingTraceShape = Trace<{ extended: boolean; data: number[]; flips: number[] }, HammingStep, HammingEvent>;

const hammingNext: Record<HammingStepKind, string> = {
  place: 'the data bits are placed',
  parity: 'the next parity bit is worked out',
  overall: 'the extra bit p0 is worked out',
  transit: 'the code word crosses the line',
  check: 'the receiver checks the next circle',
  overallCheck: 'the receiver counts the 1s in all eight bits',
  syndrome: 'the syndrome is read',
  correct: 'the receiver acts on the syndrome',
  verdict: 'the receiver says what it ends up with',
};

export function hammingTrace(run: HammingTrace): HammingTraceShape {
  const checked = tally(run.steps, ['check']);
  const steps = wrap(
    run.steps,
    hammingNext,
    (step) => ({ type: step.kind, circle: step.circle }),
    (_, i) => ({ circlesChecked: checked[i] }),
  );
  const decoded = run.decoded.join('');
  const sent = run.data.join('');
  const summary: Record<HammingTrace['outcome'], string> = {
    clean: `The data ${sent} arrived with the syndrome 0 and is read as ${decoded}.`,
    corrected:
      run.fixed === 0
        ? `No circle failed but the whole word was odd, so p0 itself had flipped. It was flipped back, and the data is read as ${decoded}.`
        : `The syndrome ${run.syndrome} named position ${run.fixed}, which was flipped back, so the data is read as ${decoded}.`,
    miscorrected: `The decoder flipped position ${run.fixed} (${ROLE[run.fixed]}) and read ${decoded}, but ${run.flips.length} bits had flipped, so the fix was wrong.`,
    double: `The circles failed but the whole word was even, so the receiver noticed two flips and asked for the word again.`,
    missed: `The syndrome was 0, so the decoder read ${decoded}, but ${run.flips.length} bits had flipped without being noticed.`,
  };
  return {
    id: 'hamming-code',
    version: 1,
    input: { extended: run.extended, data: run.data, flips: run.flips },
    initial: { kind: 'place', circle: -1, syndromeBits: [-1, -1, -1], line: -1, note: '' },
    steps,
    result: { summary: summary[run.outcome], stats: steps.at(-1)!.counters },
  };
}
