// The Enigma machine (the three-rotor army model, Enigma I): three rotors
// picked from I to V, reflector B, ring settings, start positions and a
// plugboard.
//
// No React here. `runEnigma` returns a trace: for every key press, which
// rotors turned and why, and the letter at each of the ten points of the
// electrical path from the key to the lamp. Each key press is four steps:
// the rotors turn, the current goes in, the reflector sends it back, and it
// comes out at a lamp.

export type RotorName = 'I' | 'II' | 'III' | 'IV' | 'V';

/**
 * The historical wirings. `wiring[i]` is where the wire from contact i comes
 * out. `notch` is the window letter at which the rotor lets its left-hand
 * neighbour turn on the next key press.
 */
export const ROTORS: Record<RotorName, { wiring: string; notch: string }> = {
  I: { wiring: 'EKMFLGDQVZNTOWYHXUSPAIBRCJ', notch: 'Q' },
  II: { wiring: 'AJDKSIRUXBLHWTMCQGZNPYFVOE', notch: 'E' },
  III: { wiring: 'BDFHJLCPRTXVZNYEIWGAKMUSQO', notch: 'V' },
  IV: { wiring: 'ESOVPZJAYQUIRHXLNFTGKDCMWB', notch: 'J' },
  V: { wiring: 'VZBRGITYUPSDNHLXAWMJQOFECK', notch: 'Z' },
};
export const ROTOR_NAMES = Object.keys(ROTORS) as RotorName[];

/** Reflector B: thirteen wires that join the letters in pairs. */
export const REFLECTOR_B = 'YRUHQSLDPXNGOKMIEBFZCWVJAT';
const REFLECTOR = REFLECTOR_B.split('').map((ch) => ch.charCodeAt(0) - 65);

/** Longest message the page steps through. */
export const ENIGMA_MAX_LETTERS = 30;

export const ENIGMA_PSEUDOCODE = [
  'for each key pressed:',
  '  if the middle rotor shows its notch: turn the left and middle rotors',
  '  else if the right rotor shows its notch: turn the middle rotor',
  '  turn the right rotor',
  '  c = plugboard(key), then through the right, middle and left rotors',
  '  c = reflector(c): the current turns back on another wire',
  '  c = back through the left, middle and right rotors, then plugboard(c): lamp c lights',
];

const A = 65;
const code = (ch: string) => ch.charCodeAt(0) - A;
/** 0 to Z as a capital letter, wrapping round. */
export const L = (n: number) => String.fromCharCode(A + (((n % 26) + 26) % 26));
const wrap = (n: number) => ((n % 26) + 26) % 26;
const capitals = (text: string) => text.toUpperCase().replace(/[^A-Z]/g, '');

export interface EnigmaSettings {
  /** Left, middle, right. */
  rotors: [RotorName, RotorName, RotorName];
  /** Three letters, left to right: A means the ring is not moved. */
  rings: string;
  /** Three letters, left to right: what the windows show before the first key. */
  start: string;
  /** Pairs of letters such as "AV BS CG". */
  plugs: string;
}

/** The machine with its settings turned into numbers. */
export interface Machine {
  names: RotorName[];
  /** forward[i][c]: rotor i (0 = left) read right to left. backward is the same wire the other way. */
  forward: number[][];
  backward: number[][];
  notch: number[];
  ring: number[];
  start: number[];
  /** plug[c] is the letter c is swapped with, or c itself. */
  plug: number[];
  pairs: [number, number][];
}

/** Checks the settings and builds the machine, or says what to change. */
export function buildMachine(settings: EnigmaSettings): { machine?: Machine; error?: string } {
  const names = settings.rotors;
  if (names.length !== 3 || names.some((name) => !ROTORS[name])) return { error: 'Choose each rotor from I, II, III, IV and V.' };
  if (new Set(names).size !== 3) {
    return { error: 'Choose three different rotors. The box held one of each, so the same rotor could not sit in two places.' };
  }
  const rings = capitals(settings.rings);
  const start = capitals(settings.start);
  if (rings.length !== 3) return { error: 'The ring settings need exactly three letters, left to right, for example AAA.' };
  if (start.length !== 3) return { error: 'The start positions need exactly three letters, left to right, for example ADU.' };

  const plugText = capitals(settings.plugs);
  if (plugText.length % 2 !== 0) return { error: 'The plugboard joins letters in pairs, so it needs an even number of letters, for example "AV BS".' };
  if (plugText.length > 26) return { error: 'There are only 26 sockets, so at most 13 pairs.' };
  const plug = Array.from({ length: 26 }, (_, i) => i);
  const pairs: [number, number][] = [];
  const seen = new Set<string>();
  for (let i = 0; i < plugText.length; i += 2) {
    const [a, b] = [plugText[i], plugText[i + 1]];
    if (a === b) return { error: `A cable cannot join ${a} to itself.` };
    if (seen.has(a) || seen.has(b)) return { error: `The letter ${seen.has(a) ? a : b} is plugged twice. Each socket takes one cable.` };
    seen.add(a).add(b);
    plug[code(a)] = code(b);
    plug[code(b)] = code(a);
    pairs.push([code(a), code(b)]);
  }

  const forward = names.map((name) => ROTORS[name].wiring.split('').map(code));
  const backward = forward.map((wiring) => {
    const inverse = new Array<number>(26);
    wiring.forEach((out, i) => (inverse[out] = i));
    return inverse;
  });
  return {
    machine: {
      names: [...names],
      forward,
      backward,
      notch: names.map((name) => code(ROTORS[name].notch)),
      ring: rings.split('').map(code),
      start: start.split('').map(code),
      plug,
      pairs,
    },
  };
}

/**
 * One trip through a rotor that is turned `shift` places: the signal comes
 * in at a fixed place on the machine, enters the rotor `shift` contacts
 * further round, follows the wire, and comes out `shift` places back.
 */
export const throughRotor = (wiring: number[], shift: number, c: number) => wrap(wiring[wrap(c + shift)] - shift);

/**
 * The letter on the wire at each of the ten points of the path, as fixed
 * places on the machine: the key, after the plugboard, after the right,
 * middle and left rotor, after the reflector, after the left, middle and
 * right rotor again, and after the plugboard (the lamp).
 */
export function signalPath(machine: Machine, pos: number[], key: number): number[] {
  const { forward, backward, ring, plug } = machine;
  const path = [key];
  let c = plug[key];
  path.push(c);
  for (const i of [2, 1, 0]) {
    c = throughRotor(forward[i], pos[i] - ring[i], c);
    path.push(c);
  }
  c = REFLECTOR[c];
  path.push(c);
  for (const i of [0, 1, 2]) {
    c = throughRotor(backward[i], pos[i] - ring[i], c);
    path.push(c);
  }
  c = plug[c];
  path.push(c);
  return path;
}

/** Where every key would light with the rotors standing at `pos`: the machine at one moment. */
export const permutationAt = (machine: Machine, pos: number[]) =>
  Array.from({ length: 26 }, (_, key) => signalPath(machine, pos, key)[9]);

/** Everything that happened on one key press. */
export interface KeyPress {
  key: number;
  lamp: number;
  /** Window letters (left, middle, right) before and after the rotors turned. */
  before: number[];
  after: number[];
  /** Which rotors turned (left, middle, right). */
  turned: boolean[];
  /** True when the middle rotor turned because it sat at its own notch. */
  doubleStep: boolean;
  /** The ten points of the path: see signalPath. */
  path: number[];
}

/** What a step adds to the picture: the rotors turning, then the three legs of the path. */
export type EnigmaStage = 'turn' | 'in' | 'reflect' | 'out';

export interface EnigmaStep {
  kind: EnigmaStage;
  /** Line of ENIGMA_PSEUDOCODE. */
  line: number;
  note: string;
  /** Which key press this step belongs to. */
  press: number;
  /** How many lamps have lit after this step. */
  lit: number;
}

export interface EnigmaTrace {
  machine: Machine;
  input: string;
  output: string;
  presses: KeyPress[];
  steps: EnigmaStep[];
}

/** Presses the keys one by one: the rotors turn first, then the current flows. */
function pressKeys(machine: Machine, input: string): KeyPress[] {
  const { notch } = machine;
  const pos = [...machine.start];
  const presses: KeyPress[] = [];

  for (const ch of input) {
    const before = [...pos];
    // The middle rotor's own notch moves it (and the left rotor) on: the double step.
    const doubleStep = pos[1] === notch[1];
    const turned = [doubleStep, doubleStep || pos[2] === notch[2], true];
    turned.forEach((turns, i) => {
      if (turns) pos[i] = wrap(pos[i] + 1);
    });
    const path = signalPath(machine, pos, code(ch));
    presses.push({ key: path[0], lamp: path[9], before, after: [...pos], turned, doubleStep, path });
  }
  return presses;
}

/** Encrypts without recording anything. Used by the tests and for long texts. */
export function enigma(text: string, settings: EnigmaSettings): string {
  const built = buildMachine(settings);
  if (!built.machine) throw new Error(built.error);
  return pressKeys(built.machine, capitals(text))
    .map((press) => L(press.lamp))
    .join('');
}

/** Types the message into the machine and records every key press in four steps. */
export function runEnigma(text: string, settings: EnigmaSettings): { trace?: EnigmaTrace; error?: string } {
  const built = buildMachine(settings);
  if (!built.machine) return { error: built.error };
  const machine = built.machine;
  const input = capitals(text);
  if (input.length === 0) return { error: 'Type a message with at least one letter. The keyboard has only the letters A to Z.' };
  if (input.length > ENIGMA_MAX_LETTERS) return { error: `Use at most ${ENIGMA_MAX_LETTERS} letters so the run stays short enough to follow.` };

  const presses = pressKeys(machine, input);
  const steps: EnigmaStep[] = [];
  const windows = (positions: number[]) => positions.map(L).join(' ');

  presses.forEach((press, n) => {
    const { before, after, turned, path } = press;

    let why: string;
    let line: number;
    if (press.doubleStep) {
      line = 1;
      why =
        `The middle rotor shows ${L(before[1])}, its notch letter, so it turns and takes the left rotor with it.` +
        (n > 0 && presses[n - 1].turned[1] ? ' It also turned on the last key press: this is the double step.' : '');
    } else if (turned[1]) {
      line = 2;
      why = `The right rotor shows ${L(before[2])}, its notch letter, so the middle rotor turns one place too.`;
    } else {
      line = 3;
      why = 'Only the right rotor turns.';
    }
    steps.push({
      kind: 'turn',
      line,
      press: n,
      lit: n,
      note: `Key ${L(press.key)} goes down. Before any current flows the rotors turn: ${windows(before)} becomes ${windows(after)}. ${why}`,
    });

    steps.push({
      kind: 'in',
      line: 4,
      press: n,
      lit: n,
      note:
        `The current enters at ${L(path[0])}. ` +
        (path[1] === path[0] ? `No cable is plugged into ${L(path[0])}, so it stays ${L(path[0])}. ` : `A plugboard cable swaps it to ${L(path[1])}. `) +
        `The right rotor turns it into ${L(path[2])}, the middle rotor into ${L(path[3])} and the left rotor into ${L(path[4])}.`,
    });

    steps.push({
      kind: 'reflect',
      line: 5,
      press: n,
      lit: n,
      note: `The reflector has no way through. Its wire joins ${L(path[4])} to ${L(path[5])}, so the current turns round and heads back on a different path.`,
    });

    steps.push({
      kind: 'out',
      line: 6,
      press: n,
      lit: n + 1,
      note:
        `Going back, the left rotor gives ${L(path[6])}, the middle ${L(path[7])} and the right ${L(path[8])}` +
        (path[9] === path[8] ? '' : `, and a plugboard cable swaps that to ${L(path[9])}`) +
        `. Lamp ${L(press.lamp)} lights: ${L(press.key)} became ${L(press.lamp)}.`,
    });
  });

  return {
    trace: { machine, input, output: presses.map((press) => L(press.lamp)).join(''), presses, steps },
  };
}

/**
 * Where a guessed word (a crib) could sit under the ciphertext. Enigma never
 * turns a letter into itself, so any place where a crib letter lines up with
 * the same ciphertext letter is ruled out at once.
 */
export function cribPositions(ciphertext: string, crib: string): { offset: number; clashes: number[] }[] {
  const text = capitals(ciphertext);
  const word = capitals(crib);
  const out: { offset: number; clashes: number[] }[] = [];
  for (let offset = 0; offset + word.length <= text.length; offset++) {
    const clashes: number[] = [];
    for (let i = 0; i < word.length; i++) if (text[offset + i] === word[i]) clashes.push(i);
    out.push({ offset, clashes });
  }
  return out;
}
