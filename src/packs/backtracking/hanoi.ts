// The Tower of Hanoi, solved by recursion. To move n discs, move the n - 1
// smaller ones out of the way, move the biggest, then move the n - 1 back on
// top of it. The trace records every call, every move and every return, so
// the page can show the discs and the call stack side by side.

export const MIN_DISCS = 2;
export const MAX_DISCS = 7;
export const PEG_NAMES = ['A', 'B', 'C'] as const;

/** One call that has started and not yet returned. Pegs are 0, 1, 2 for A, B, C. */
export interface HanoiFrame {
  n: number;
  source: number;
  target: number;
  spare: number;
}

export type HanoiKind = 'call' | 'move' | 'return';

export interface HanoiStep {
  kind: HanoiKind;
  note: string;
  line: number;
  /** The discs on each peg, from the bottom up. Disc 1 is the smallest. */
  pegs: number[][];
  /** The call stack, oldest call first. */
  frames: HanoiFrame[];
  /** The disc moved in this step, and where it went. */
  moved?: { disc: number; from: number; to: number };
  moves: number;
  calls: number;
}

export interface HanoiTrace {
  n: number;
  steps: HanoiStep[];
  /** Every move in order: the disc, the peg it left and the peg it went to. */
  moves: { disc: number; from: number; to: number }[];
}

export const hanoiPseudocode = [
  'hanoi(n, source, target, spare):',
  '  if n == 1:',
  '    move disc 1 from source to target',
  '    return',
  '  hanoi(n - 1, source, spare, target)',
  '  move disc n from source to target',
  '  hanoi(n - 1, spare, target, source)',
];

export const frameName = (f: HanoiFrame) => `hanoi(${f.n}, ${PEG_NAMES[f.source]}, ${PEG_NAMES[f.target]}, ${PEG_NAMES[f.spare]})`;

const discs = (k: number) => (k === 1 ? '1 disc' : `${k} discs`);
const top = (k: number) => (k === 1 ? 'disc 1' : `the top ${k} discs`);

/** Solves the puzzle for n discs from peg A to peg C and records every step. */
export function runHanoi(n: number): HanoiTrace {
  const pegs: number[][] = [Array.from({ length: n }, (_, i) => n - i), [], []];
  const frames: HanoiFrame[] = [];
  const steps: HanoiStep[] = [];
  const moves: HanoiTrace['moves'] = [];
  let calls = 0;

  const snap = (kind: HanoiKind, line: number, note: string, moved?: HanoiStep['moved']) =>
    steps.push({ kind, line, note, moved, pegs: pegs.map((peg) => [...peg]), frames: frames.map((f) => ({ ...f })), moves: moves.length, calls });

  const move = (disc: number, from: number, to: number) => {
    const taken = pegs[from].pop();
    // The recursion never breaks the rules, but a wrong move would show up here rather than silently.
    if (taken !== disc) throw new Error(`disc ${disc} is not on top of peg ${PEG_NAMES[from]}`);
    pegs[to].push(disc);
    moves.push({ disc, from, to });
  };

  // `callLine` is the line of the caller that made this call (0 for the first call, made by the page).
  const hanoi = (k: number, source: number, target: number, spare: number, callLine: number) => {
    const frame = { n: k, source, target, spare };
    const caller = frames[frames.length - 1];
    frames.push(frame);
    calls++;
    const [s, t, p] = [PEG_NAMES[source], PEG_NAMES[target], PEG_NAMES[spare]];
    if (!caller) {
      snap('call', callLine, `Call ${frameName(frame)}: move all ${discs(k)} from ${s} to ${t}, using ${p} as the spare peg.`);
    } else if (callLine === 4) {
      snap(
        'call',
        callLine,
        `${frameName(caller)} must first clear ${top(k)} off disc ${caller.n}, so it calls ${frameName(frame)}: move ${top(k)} from ${s} to ${t}.`,
      );
    } else {
      snap('call', callLine, `Disc ${caller.n} is in place, so ${frameName(caller)} calls ${frameName(frame)} to put ${top(k)} back on top of it, on ${t}.`);
    }

    if (k === 1) {
      move(1, source, target);
      snap('move', 2, `n is 1, the base case: no more calls are needed. Move disc 1 from ${s} to ${t}.`, { disc: 1, from: source, to: target });
      frames.pop();
      snap('return', 3, caller ? `${frameName(frame)} is done and returns. ${frameName(caller)} carries on where it stopped.` : `${frameName(frame)} is done.`);
      return;
    }

    hanoi(k - 1, source, spare, target, 4);
    move(k, source, target);
    snap(
      'move',
      5,
      `Back in ${frameName(frame)}: ${k === 2 ? 'disc 1, which was above disc 2, is' : `the ${k - 1} discs above disc ${k} are`} now on ${p}, so disc ${k} is free. Move it from ${s} to ${t}.`,
      { disc: k, from: source, to: target },
    );
    hanoi(k - 1, spare, target, source, 6);
    frames.pop();
    snap(
      'return',
      6,
      caller
        ? `${frameName(frame)} is done: ${discs(k)} now sit on ${t}. It returns, and ${frameName(caller)} carries on.`
        : `${frameName(frame)} is done: all ${discs(k)} are on ${t}, in ${moves.length} moves. That is 2^${k} − 1, the fewest possible.`,
    );
  };

  hanoi(n, 0, 2, 1, 0);
  return { n, steps, moves };
}

/** The fewest moves for n discs: 2^n − 1. */
export const fewestMoves = (n: number) => 2 ** n - 1;
