// Wraps the stream cipher pages' steps in the shared trace shape (engine/trace.ts). Nothing is recomputed:
// each topic's own run function stays the only place where its steps are made, and every sentence here is
// that step's own note, or is built from fields the step already holds.

import type { Trace, TraceStep } from '../../engine/trace';
import { asHex } from './bytes';
import type { ChachaStep, ChachaTrace } from './chacha';
import type { LfsrStep, LfsrTrace } from './lfsr';
import type { OtpStep, OtpTrace } from './otp';
import type { Rc4Step, Rc4Trace } from './rc4';

/* ---------- One-time pad ---------- */

/** What the page draws for a step: which bit is lit, how many bits of each byte show, how many bytes are done. */
export type OtpPicture = { kind: OtpStep['kind'] | 'start'; byte: number; bit: number; bytesDone: number };
export type OtpEvent = { type: OtpStep['kind']; byte: number; bit: number };

export const otpPicture = ({ kind, byte, bit, bytesDone }: OtpStep): OtpPicture => ({ kind, byte, bit, bytesDone });

export function otpTrace(trace: OtpTrace): Trace<{ message: number[]; pad: number[] }, OtpPicture, OtpEvent> {
  let bits = 0;
  const steps = trace.steps.map((step, i): TraceStep<OtpPicture, OtpEvent> => {
    if (step.kind === 'bit') bits++;
    return {
      index: i + 1,
      event: { type: step.kind, byte: step.byte, bit: step.bit },
      change: otpPicture(step),
      counters: { bits, bytes: step.bytesDone },
      explain: { what: step.note },
      a11y: step.note,
      phase: step.kind,
    };
  });
  return {
    id: 'one-time-pad',
    version: 1,
    input: { message: trace.message, pad: trace.pad },
    // Before the first step no bit is lit and no result bit shows.
    initial: { kind: 'start', byte: 0, bit: -1, bytesDone: 0 },
    steps,
    result: { summary: `The ciphertext is ${asHex(trace.cipher)}.`, stats: steps.at(-1)!.counters },
  };
}

/* ---------- Linear feedback shift register ---------- */

export type LfsrPicture = Omit<Pick<LfsrStep, 'kind' | 'clocks' | 'state' | 'next' | 'bytesDone'>, 'kind'> & { kind: LfsrStep['kind'] | 'start' };
export type LfsrEvent = { type: LfsrStep['kind']; feedback?: number; out?: number };

export const lfsrPicture = ({ kind, clocks, state, next, bytesDone }: LfsrStep): LfsrPicture => ({ kind, clocks, state, next, bytesDone });

export function lfsrTrace(trace: LfsrTrace): Trace<{ n: number; taps: number[]; seed: number[]; message: number[] }, LfsrPicture, LfsrEvent> {
  const steps = trace.steps.map(
    (step, i): TraceStep<LfsrPicture, LfsrEvent> => ({
      index: i + 1,
      event: { type: step.kind, feedback: step.feedback, out: step.out },
      change: lfsrPicture(step),
      counters: { clocks: step.clocks, bytes: step.bytesDone },
      explain: { what: step.note },
      a11y: step.note,
      phase: step.kind,
    }),
  );
  const stuck = trace.seed.every((bit) => bit === 0);
  const cipher = asHex(trace.cipher);
  return {
    id: 'lfsr',
    version: 1,
    input: { n: trace.n, taps: trace.taps, seed: trace.seed, message: trace.message },
    // Before the first clock the register holds the starting bits.
    initial: { kind: 'start', clocks: 0, state: trace.seed, next: trace.seed, bytesDone: 0 },
    steps,
    result: {
      summary: stuck
        ? `The register stays all zeros, so the keystream is all 0s and the ciphertext ${cipher} is the message unchanged.`
        : `The register repeats after ${trace.period} of a possible ${trace.maxPeriod} clocks, and the ciphertext is ${cipher}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

/* ---------- RC4 ---------- */

export type Rc4Picture = Omit<Pick<Rc4Step, 'phase' | 'i' | 'j' | 's' | 'swap' | 't' | 'keyAt' | 'outputs'>, 'phase'> & { phase: Rc4Step['phase'] | 'start' };
export type Rc4Event = { type: Rc4Step['phase']; i: number; j: number; swap?: [number, number]; t?: number };

export const rc4Picture = ({ phase, i, j, s, swap, t, keyAt, outputs }: Rc4Step): Rc4Picture => ({ phase, i, j, s, swap, t, keyAt, outputs });

export function rc4Trace(trace: Rc4Trace): Trace<{ size: number; key: number[]; message: number[] }, Rc4Picture, Rc4Event> {
  let swaps = 0;
  const steps = trace.steps.map((step, i): TraceStep<Rc4Picture, Rc4Event> => {
    if (step.phase === 'ksa' || step.phase === 'move') swaps++;
    // At the teaching sizes the whole array is short enough to read out; at 256 entries it is not.
    const array = trace.text ? '' : ` S is now ${step.s.join(' ')}.`;
    return {
      index: i + 1,
      event: { type: step.phase, i: step.i, j: step.j, swap: step.swap, t: step.t },
      change: rc4Picture(step),
      counters: { swaps, keystream: step.outputs },
      explain: { what: step.note },
      a11y: step.note + array,
      phase: step.phase,
    };
  });
  const show = (values: number[]) => (trace.text ? asHex(values) : values.join(' '));
  return {
    id: 'rc4',
    version: 1,
    input: { size: trace.size, key: trace.key, message: trace.message },
    // Before the first step S holds 0 to N - 1 in order, as the page draws it.
    initial: { phase: 'start', i: 0, j: 0, s: Array.from({ length: trace.size }, (_, v) => v), outputs: 0 },
    steps,
    result: {
      summary: `The keystream is ${show(trace.keystream)}, and the ciphertext is ${show(trace.cipher)}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}

/* ---------- ChaCha20 ---------- */

export type ChachaPicture = Omit<Pick<ChachaStep, 'kind' | 'round' | 'quarter' | 'places' | 'changed' | 'state'>, 'kind'> & { kind: ChachaStep['kind'] | 'start' };
export type ChachaEvent = { type: ChachaStep['kind']; round: number; quarter?: number };

export const chachaPicture = ({ kind, round, quarter, places, changed, state }: ChachaStep): ChachaPicture => ({
  kind,
  round,
  quarter,
  places,
  changed,
  state,
});

/** Whole quarter rounds finished after a step, counted the same way as the page's "Quarter rounds" counter. */
function quartersDone(step: ChachaStep): number {
  if (step.kind === 'line') return step.quarter! + (step.line === 5 ? 1 : 0);
  if (step.kind === 'quarter') return 4 + step.quarter! + 1;
  if (step.kind === 'round') return step.round * 4;
  return 80;
}

export function chachaTrace(trace: ChachaTrace): Trace<{ key: number[]; nonce: number[]; counter: number; message: number[] }, ChachaPicture, ChachaEvent> {
  const steps = trace.steps.map((step, i): TraceStep<ChachaPicture, ChachaEvent> => {
    const quarters = quartersDone(step);
    return {
      index: i + 1,
      event: { type: step.kind, round: step.round, quarter: step.quarter },
      change: chachaPicture(step),
      counters: {
        quarterRounds: quarters,
        rounds: Math.floor(quarters / 4),
        keystreamBytes: step.kind === 'bytes' || step.kind === 'xor' ? trace.block.length : 0,
      },
      explain: { what: step.note },
      a11y: step.note,
      phase: step.kind,
    };
  });
  return {
    id: 'chacha20',
    version: 1,
    input: { key: trace.key, nonce: trace.nonce, counter: trace.counter, message: trace.message },
    // Before round 1 the grid is the starting state.
    initial: { kind: 'start', round: 0, places: [], changed: [], state: trace.start },
    steps,
    result: {
      summary:
        trace.message.length > 0
          ? `The ciphertext is ${asHex(trace.cipher)}.`
          : `The 64 keystream bytes for counter ${trace.counter} are ${asHex(trace.block)}.`,
      stats: steps.at(-1)!.counters,
    },
  };
}
