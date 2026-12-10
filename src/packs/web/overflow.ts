// A buffer overflow in a pretend program. No React here, and no real machine code.
//
// main calls check_password(input), which copies the input into an 8-byte
// buffer on the stack. Above the buffer sit (with the canary switched on) a
// canary, then main's saved frame pointer, then the return address, then
// main's own variables. runOverflow copies the input one byte at a time into
// that pretend memory, then plays the function's return: the canary check,
// restoring the frame pointer, and the jump to whatever the return address
// now says. The addresses are made up and small so they can be read.

export type CopyMode = 'unchecked' | 'bounded';
export type Region = 'buffer' | 'canary' | 'frame' | 'return' | 'caller';

export const BUFFER_SIZE = 8;
export const MAX_INPUT = 32;
export const PASSWORD = 'tulip42';

/** Where main carries on after the call: the return address the call saved. */
export const RETURN_TO = 0x40118a;
/** A function in the program that should only run after the right password. */
export const OPEN_VAULT = 0x404152;
/** The program's code lives between these pretend addresses. */
export const CODE_START = 0x401000;
export const CODE_END = 0x405000;
/** main's frame pointer, saved by check_password. */
export const MAIN_FRAME = 0x8010;

const ORIGINAL: Record<Region, number[]> = {
  // Leftovers from whatever used this memory before.
  buffer: [0x3f, 0x00, 0x91, 0x7c, 0x00, 0x00, 0x2e, 0x05],
  // A random value picked when the program starts. Its first byte is zero on
  // purpose, as in glibc, so string functions stop when they reach it.
  canary: [0x00, 0x9c, 0x3e, 0x71, 0xd2, 0x5a, 0x18, 0xe4],
  frame: littleEndian(MAIN_FRAME),
  return: littleEndian(RETURN_TO),
  caller: [0x03, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x2a, 0x7c, 0x51, 0x00, 0x00, 0x00, 0x00, 0x00],
};

export const REGION_NAME: Record<Region, string> = {
  buffer: 'buf',
  canary: 'canary',
  frame: 'saved frame pointer',
  return: 'return address',
  caller: "main's variables",
};

/** The 8 bytes of a number as they lie in memory on an x86-64 machine: lowest byte first. */
function littleEndian(value: number): number[] {
  const bytes: number[] = [];
  for (let i = 0; i < 8; i++) bytes.push(Math.floor(value / 256 ** i) % 256);
  return bytes;
}

/** Reads 8 bytes, lowest first, as a hex address such as 0x40118a. */
export function readAddress(bytes: number[]): string {
  const hex = [...bytes]
    .reverse()
    .map((byte) => byte.toString(16).padStart(2, '0'))
    .join('')
    .replace(/^0+/, '');
  return `0x${hex || '0'}`;
}

export const hex = (value: number) => `0x${value.toString(16)}`;
export const byteHex = (byte: number) => byte.toString(16).padStart(2, '0');

export interface Layout {
  /** The address of memory[0], the lowest byte drawn. */
  base: number;
  /** Which part of the frame each byte belongs to, from the lowest address up. */
  cells: Region[];
  /** Where each part starts in memory. */
  start: Partial<Record<Region, number>>;
  original: number[];
}

/** The stack frame of check_password, from buf (lowest address) up to main's variables. */
export function frameLayout(canary: boolean): Layout {
  const order: Region[] = canary ? ['buffer', 'canary', 'frame', 'return', 'caller'] : ['buffer', 'frame', 'return', 'caller'];
  const cells: Region[] = [];
  const original: number[] = [];
  const start: Partial<Record<Region, number>> = {};
  for (const region of order) {
    start[region] = cells.length;
    for (const byte of ORIGINAL[region]) {
      cells.push(region);
      original.push(byte);
    }
  }
  // main's variables always start at 0x7ff0, so the frame below them shifts down when the canary is added.
  return { base: 0x8000 - cells.length, cells, start, original };
}

export type Phase = 'frame' | 'write' | 'compare' | 'canary' | 'restore' | 'return';

export interface OverflowStep {
  phase: Phase;
  /** Line of the pseudocode this step belongs to. */
  line: number;
  note: string;
  /** Every byte of the frame after this step. */
  memory: number[];
  /** Which bytes the copy has written so far. */
  written: boolean[];
  /** The byte written on this step. */
  at?: number;
  /** The part of the frame being looked at on this step. */
  focus?: Region;
  /** Set once the canary has been checked. */
  canary?: 'intact' | 'damaged';
  final?: boolean;
}

export type Outcome =
  | { kind: 'refused'; frameDamaged: boolean }
  | { kind: 'accepted'; frameDamaged: boolean }
  | { kind: 'detected' }
  | { kind: 'hijacked' }
  | { kind: 'crashed'; target: string; inCode: boolean };

export interface OverflowTrace {
  mode: CopyMode;
  canary: boolean;
  input: string;
  layout: Layout;
  /** How many bytes the copy wrote, the closing zero included. */
  written: number;
  /** How many of them landed past the end of buf. */
  past: number;
  /** Characters the bounded copy left out. */
  cut: number;
  /** What check_password worked out before returning: was it the password? */
  ok: boolean;
  steps: OverflowStep[];
  outcome: Outcome;
  /** What the program prints, or how it ends. */
  output: string;
}

const show = (ch: number) => (ch === 0 ? 'the zero byte' : `'${String.fromCharCode(ch)}' (0x${byteHex(ch)})`);
const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;
const ordinal = (n: number) => `${n}${n % 10 === 1 && n % 100 !== 11 ? 'st' : n % 10 === 2 && n % 100 !== 12 ? 'nd' : n % 10 === 3 && n % 100 !== 13 ? 'rd' : 'th'}`;

/**
 * Copies one input into the pretend stack frame and plays the return.
 * `error` is set, with no trace, when the input cannot be used.
 */
export function runOverflow(input: string, mode: CopyMode, canary: boolean): { trace?: OverflowTrace; error?: string } {
  if (input.length > MAX_INPUT) {
    return { error: `Keep the input to ${MAX_INPUT} characters or fewer, so that every byte fits in the picture.` };
  }
  if (/[^\x20-\x7e]/.test(input)) {
    return { error: 'Use plain letters, digits, spaces and punctuation from a standard keyboard: each of them is exactly one byte.' };
  }

  const layout = frameLayout(canary);
  const memory = [...layout.original];
  const written = memory.map(() => false);
  const at = (index: number) => hex(layout.base + index);
  const regionOf = (index: number) => layout.cells[index];
  const steps: OverflowStep[] = [];
  const snapshot = (step: Omit<OverflowStep, 'memory' | 'written'>) => steps.push({ ...step, memory: [...memory], written: [...written] });
  const bytes = [...input].map((ch) => ch.charCodeAt(0));

  // 1. The frame as check_password starts.
  snapshot({
    phase: 'frame',
    line: 0,
    focus: 'return',
    note: `main calls check_password. The call saves the return address ${hex(RETURN_TO)}, where main carries on afterwards, and the function saves main's frame pointer ${hex(MAIN_FRAME)}${
      canary ? ' and puts a canary, a secret random value, just above buf' : ''
    }. buf gets 8 bytes at ${at(0)}, still holding leftovers from earlier.`,
  });

  // 2. The copy, one byte per step.
  const lines = { write: 2, zero: 3 };
  const limit = mode === 'bounded' ? Math.min(bytes.length, BUFFER_SIZE - 1) : bytes.length;
  const cut = bytes.length - limit;
  const toWrite = [...bytes.slice(0, limit), 0];
  let past = 0;
  toWrite.forEach((byte, i) => {
    const region = regionOf(i);
    const before = memory[i];
    memory[i] = byte;
    written[i] = true;
    const outside = region !== 'buffer';
    if (outside) past++;
    const offset = i - layout.start[region]!;
    const where = outside ? `byte ${offset + 1} of the ${REGION_NAME[region]}, at ${at(i)}` : `buf[${i}] at ${at(i)}`;
    let note: string;
    if (byte === 0) {
      note =
        mode === 'bounded'
          ? cut > 0
            ? `buf has room for 7 characters and the zero that ends the text, so the loop stops after 7. The zero goes into buf[${i}]. The other ${plural(cut, 'character')} of the input are never copied.`
            : `The input has run out, so the loop stops and writes the zero that ends the text into buf[${i}].`
          : `The ${ordinal(i + 1)} byte is the zero that ends the text. It goes into ${where}, and the copy stops.`;
      if (outside) note += before === 0 ? ' That byte was already zero, so its value does not change.' : ` It was 0x${byteHex(before)}, so the ${REGION_NAME[region]} has changed.`;
    } else if (outside && i === BUFFER_SIZE) {
      note = `The ${ordinal(i + 1)} byte, ${show(byte)}, goes to ${at(i)}. buf has only 8 bytes and nothing checks i, so the copy runs on into the ${REGION_NAME[region]} next to it.`;
    } else if (outside && offset === 0) {
      note = `The ${ordinal(i + 1)} byte, ${show(byte)}, reaches the ${REGION_NAME[region]} at ${at(i)}.${
        region === 'return' ? ' This is the address the function will jump to when it returns.' : ''
      }`;
    } else if (outside) {
      note = `The ${ordinal(i + 1)} byte, ${show(byte)}, overwrites ${where}.`;
    } else {
      note = `The ${ordinal(i + 1)} byte, ${show(byte)}, goes into ${where}.`;
    }
    snapshot({ phase: 'write', line: byte === 0 ? lines.zero : lines.write, at: i, focus: region, note });
  });

  // 3. The comparison. C reads buf up to its zero byte, wherever that now is.
  const text = String.fromCharCode(...toWrite.slice(0, -1));
  const ok = text === PASSWORD;
  snapshot({
    phase: 'compare',
    line: 4,
    focus: 'buffer',
    note:
      (past > 0
        ? `check_password compares buf with the password. C reads buf up to its zero byte, which now lies past the end, so it compares all ${plural(text.length, 'character')}: `
        : `check_password compares buf, "${text}", with the password: `) +
      (ok ? 'they are the same, so it will answer yes.' : 'they differ, so it will answer no.') +
      (ok && cut > 0 ? ` Cutting the input kept memory safe, but "${input}" now counts as the right password. The code should also refuse input that is too long.` : ''),
  });

  const bytesOf = (name: Region) => {
    const from = layout.start[name]!;
    return memory.slice(from, from + 8);
  };
  const changed = (name: Region) => bytesOf(name).some((byte, i) => byte !== layout.original[layout.start[name]! + i]);
  let outcome: Outcome;
  let output: string;

  // 4. The canary check the compiler adds before the return.
  if (canary) {
    const damaged = changed('canary');
    const differ = bytesOf('canary').filter((byte, i) => byte !== layout.original[layout.start.canary! + i]).length;
    snapshot({
      phase: 'canary',
      line: 5,
      focus: 'canary',
      canary: damaged ? 'damaged' : 'intact',
      final: damaged,
      note: damaged
        ? `Before returning, the function compares the canary with the copy the program keeps elsewhere. ${differ === 8 ? 'All 8 bytes differ' : `${differ} of its 8 bytes differ`}, so something has written past buf. The program stops at once with "stack smashing detected", before the return address can be used.`
        : `Before returning, the function compares the canary with the copy the program keeps elsewhere. ${
            past > 0 ? 'The copy did write into it, but only a zero over a byte that was already zero, so all' : 'All'
          } 8 bytes match and the function may return.`,
    });
    if (damaged) {
      outcome = { kind: 'detected' };
      output = '*** stack smashing detected ***: terminated';
      return { trace: { mode, canary, input, layout, written: toWrite.length, past, cut, ok, steps, outcome, output } };
    }
  }

  // 5. Restoring main's frame pointer.
  const frame = readAddress(bytesOf('frame'));
  const frameDamaged = changed('frame');
  snapshot({
    phase: 'restore',
    line: 6,
    focus: 'frame',
    canary: canary ? 'intact' : undefined,
    note: frameDamaged
      ? `The function puts main's frame pointer back from ${at(layout.start.frame!)}. It now reads ${frame} instead of ${hex(MAIN_FRAME)}, so main has lost track of where its own variables are.`
      : `The function puts main's frame pointer back from ${at(layout.start.frame!)}: ${frame}, as it was.`,
  });

  // 6. The return: a jump to whatever the return address says.
  const target = readAddress(bytesOf('return'));
  const targetValue = parseInt(target.slice(2), 16);
  const base = { phase: 'return' as const, line: 6, focus: 'return' as const, canary: canary ? ('intact' as const) : undefined, final: true };
  if (targetValue === RETURN_TO) {
    outcome = ok ? { kind: 'accepted', frameDamaged } : { kind: 'refused', frameDamaged };
    output = ok ? 'Vault open.' : 'Wrong password.';
    snapshot({
      ...base,
      note:
        // The printed text ends in a full stop of its own, so the next sentence follows the closing quote.
        `The return address still reads ${hex(RETURN_TO)}, so the program goes back into main, which prints "${output}" ` +
        (frameDamaged
          ? 'But main now reads its variables from the wrong place, and when main itself returns the program is likely to crash.'
          : past > 0
            ? 'The copy wrote past buf, but this time nothing that mattered changed.'
            : 'Everything the copy wrote stayed inside buf.'),
    });
  } else if (targetValue === OPEN_VAULT) {
    outcome = { kind: 'hijacked' };
    output = 'Vault open.';
    snapshot({
      ...base,
      note: `The return address now reads ${target}, the address of open_vault. The program jumps there instead of back to main, and the vault opens although the password was wrong. The last three characters of the input, R, A and @, are the bytes 52 41 40: that address, lowest byte first.`,
    });
  } else {
    const inCode = targetValue >= CODE_START && targetValue < CODE_END;
    outcome = { kind: 'crashed', target, inCode };
    output = 'Segmentation fault';
    snapshot({
      ...base,
      note: inCode
        ? `The return address now reads ${target}. That is inside the program's code but not the start of anything, so the processor runs whatever happens to be there and the program soon crashes. An attacker who chooses these bytes chooses where it goes.`
        : `The return address now reads ${target}. No code lives there, so the processor faults and the program crashes. An attacker who chooses these bytes can send the program anywhere instead.`,
    });
  }

  return { trace: { mode, canary, input, layout, written: toWrite.length, past, cut, ok, steps, outcome, output } };
}
