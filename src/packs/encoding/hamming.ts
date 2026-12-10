// The Hamming(7,4) code: four data bits, three parity bits, and a syndrome
// that names the position of a single flipped bit. The extended (8,4) form
// adds one overall parity bit so that two flips are noticed. No React here.

/** Which positions each parity bit covers: position i is covered by p when p is one of the powers of two that add up to i. */
export const PARITY_POSITIONS = [1, 2, 4] as const;
export const covers = (p: number) => [1, 2, 3, 4, 5, 6, 7].filter((i) => (i & p) !== 0);
export const DATA_POSITIONS = [3, 5, 6, 7];

/** The name of what sits at each position, 0 to 7. Position 0 is the extra overall parity bit of (8,4). */
export const ROLE = ['p0', 'p1', 'p2', 'd1', 'p4', 'd2', 'd3', 'd4'];

/** Encodes four data bits. Returns eight bits: index 0 is the overall parity, 1 to 7 the Hamming(7,4) code word. */
export function encode(data: number[]): number[] {
  const code = [0, 0, 0, 0, 0, 0, 0, 0];
  DATA_POSITIONS.forEach((pos, k) => (code[pos] = data[k]));
  for (const p of PARITY_POSITIONS) code[p] = covers(p).filter((i) => i !== p).reduce((sum, i) => sum + code[i], 0) % 2;
  code[0] = code.slice(1).reduce((a, b) => a + b, 0) % 2;
  return code;
}

/** The syndrome of a received word (indexes 1 to 7 are used): the sum of the parity positions whose circle is odd. */
export function syndromeOf(code: number[]): number {
  let syndrome = 0;
  for (const p of PARITY_POSITIONS) if (covers(p).reduce((sum, i) => sum + code[i], 0) % 2 === 1) syndrome += p;
  return syndrome;
}

export type HammingStepKind = 'place' | 'parity' | 'overall' | 'transit' | 'check' | 'overallCheck' | 'syndrome' | 'correct' | 'verdict';

export interface HammingStep {
  kind: HammingStepKind;
  /** Which circle (0, 1, 2 for p1, p2, p4) a parity or check step is about, or -1. */
  circle: number;
  /** Syndrome bits found so far by the receiver, for p1, p2, p4. -1 while not yet checked. */
  syndromeBits: number[];
  /** Pseudocode line, or -1. */
  line: number;
  note: string;
}

/** What the decoder decided to do. */
export type Outcome = 'clean' | 'corrected' | 'miscorrected' | 'double' | 'missed';

export interface HammingTrace {
  extended: boolean;
  data: number[];
  /** Eight bits; index 0 is used only when extended. */
  sent: number[];
  received: number[];
  flips: number[];
  /** The result of each circle's check at the receiver: 1 means odd, so it fails. */
  checks: number[];
  syndrome: number;
  /** Whether all eight bits are even at the receiver (extended only). */
  overallEven: boolean;
  /** The position the decoder flips back, or -1. */
  fixed: number;
  /** The word after correction. */
  corrected: number[];
  /** The data bits read from the corrected word. */
  decoded: number[];
  outcome: Outcome;
  steps: HammingStep[];
}

export type HammingResult = { ok: true; trace: HammingTrace } | { ok: false; error: string };

const ones = (bits: number[]) => bits.reduce((a, b) => a + b, 0);
const listOf = (items: (string | number)[]) =>
  items.length <= 1 ? items.join('') : `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
const oneCount = (count: number) => `${count} ${count === 1 ? 'one' : 'ones'}`;
const CIRCLE = ['p1', 'p2', 'p4'];

/** Reads the four data bits. */
export function parseData(text: string): number[] | { error: string } {
  const packed = text.replace(/\s+/g, '');
  if (packed.length === 0) return { error: 'Type four data bits, for example 1011.' };
  if (!/^[01]+$/.test(packed)) return { error: 'Use only the digits 0 and 1.' };
  if (packed.length !== 4) return { error: `That is ${packed.length} bits. Hamming(7,4) protects exactly four, so type four bits such as 1011.` };
  return [...packed].map(Number);
}

/** Encodes, sends through a line that flips the chosen positions, and decodes, recording every step. */
export function runHamming(dataText: string, flips: number[], extended: boolean): HammingResult {
  const data = parseData(dataText);
  if ('error' in data) return { ok: false, error: data.error };
  const lowest = extended ? 0 : 1;
  const flipped = [...new Set(flips.filter((i) => Number.isInteger(i) && i >= lowest && i <= 7))].sort((a, b) => a - b);
  const sent = encode(data);
  if (!extended) sent[0] = 0;
  const steps: HammingStep[] = [];
  const unknown = [-1, -1, -1];

  steps.push({
    kind: 'place',
    circle: -1,
    syndromeBits: unknown,
    line: 0,
    note: `Put the data bits ${data.join(' ')} into positions 3, 5, 6 and 7. Positions 1, 2 and 4, the powers of two, are kept free for the parity bits.`,
  });

  PARITY_POSITIONS.forEach((p, k) => {
    const others = covers(p).filter((i) => i !== p);
    const count = ones(others.map((i) => sent[i]));
    steps.push({
      kind: 'parity',
      circle: k,
      syndromeBits: unknown,
      line: 1,
      note: `Parity bit p${p} sits at position ${p} and covers positions ${listOf(covers(p))}: the ${CIRCLE[k]} circle. The data there is ${others.map((i) => sent[i]).join(' ')}: ${oneCount(count)}, so p${p} = ${sent[p]} to make the circle even.`,
    });
  });

  if (extended) {
    const count = ones(sent.slice(1));
    steps.push({
      kind: 'overall',
      circle: -1,
      syndromeBits: unknown,
      line: 2,
      note: `The extra bit p0 covers everything. Positions 1 to 7 hold ${oneCount(count)}, so p0 = ${sent[0]} makes all eight bits even.`,
    });
  }

  const received = sent.map((bit, i) => (flipped.includes(i) ? 1 - bit : bit));
  const sentWord = (extended ? sent : sent.slice(1)).join('');
  steps.push({
    kind: 'transit',
    circle: -1,
    syndromeBits: unknown,
    line: -1,
    note:
      flipped.length === 0
        ? `The code word ${sentWord} crosses the line untouched. The receiver does not know that, so it checks every circle.`
        : `The code word ${sentWord} is sent. On the way, noise flips position${flipped.length === 1 ? '' : 's'} ${listOf(flipped)}. The receiver does not know which.`,
  });

  const checks: number[] = [];
  PARITY_POSITIONS.forEach((p, k) => {
    const values = covers(p).map((i) => received[i]);
    const count = ones(values);
    checks.push(count % 2);
    steps.push({
      kind: 'check',
      circle: k,
      syndromeBits: [0, 1, 2].map((j) => (j <= k ? checks[j] : -1)),
      line: 3,
      note:
        count % 2 === 0
          ? `The ${CIRCLE[k]} circle: positions ${listOf(covers(p))} hold ${values.join(' ')}, ${oneCount(count)}. Even, so this circle is fine. Syndrome bit for p${p}: 0.`
          : `The ${CIRCLE[k]} circle: positions ${listOf(covers(p))} hold ${values.join(' ')}, ${oneCount(count)}. Odd, so something in this circle flipped. Syndrome bit for p${p}: 1.`,
    });
  });

  const syndrome = checks[0] + 2 * checks[1] + 4 * checks[2];
  const overallEven = ones(received) % 2 === 0;
  if (extended) {
    steps.push({
      kind: 'overallCheck',
      circle: -1,
      syndromeBits: checks,
      line: 4,
      note: overallEven
        ? `All eight bits together hold ${oneCount(ones(received))}, an even number. Either nothing flipped or an even number of bits did.`
        : `All eight bits together hold ${oneCount(ones(received))}, an odd number. An odd number of bits flipped, most likely exactly one.`,
    });
  }

  const binary = `${checks[2]}${checks[1]}${checks[0]}`;
  steps.push({
    kind: 'syndrome',
    circle: -1,
    syndromeBits: checks,
    line: 5,
    note:
      syndrome === 0
        ? `Read the syndrome bits as p4 p2 p1: ${binary}, which is 0. No circle failed, so no position is named.`
        : `Read the syndrome bits as p4 p2 p1: ${binary}, the binary number for ${syndrome}. The only position inside exactly the failing circles is position ${syndrome}.`,
  });

  // What the decoder does with the syndrome.
  let fixed = -1;
  let outcome: Outcome;
  let action: string;
  if (extended && overallEven && syndrome !== 0) {
    outcome = 'double';
    action = `The circles fail but the whole word is even. One flip would have made it odd, so at least two bits flipped. The receiver cannot tell which, so it fixes nothing and asks for the word again.`;
  } else if (syndrome === 0 && (!extended || overallEven)) {
    outcome = flipped.length === 0 ? 'clean' : 'missed';
    action = 'Nothing to fix.';
  } else {
    fixed = syndrome === 0 ? 0 : syndrome;
    const right = flipped.length === 1 && flipped[0] === fixed;
    outcome = right ? 'corrected' : 'miscorrected';
    action =
      fixed === 0
        ? `No circle failed but the whole word is odd, so the flipped bit must be p0 itself. Flip it back.`
        : `Flip position ${fixed} (${ROLE[fixed]}) back from ${received[fixed]} to ${1 - received[fixed]}.`;
  }
  const corrected = received.map((bit, i) => (i === fixed ? 1 - bit : bit));
  steps.push({ kind: 'correct', circle: -1, syndromeBits: checks, line: fixed >= 0 ? 6 : -1, note: action });

  const decoded = DATA_POSITIONS.map((i) => corrected[i]);
  const same = decoded.join('') === data.join('');
  let verdict: string;
  switch (outcome) {
    case 'clean':
      verdict = `Read the data from positions 3, 5, 6 and 7: ${decoded.join(' ')}. It matches what was sent.`;
      break;
    case 'corrected':
      verdict = `Read the data from positions 3, 5, 6 and 7: ${decoded.join(' ')}. The flipped bit was found and fixed without asking the sender again.`;
      break;
    case 'double': {
      // What the plain (7,4) decoder would have done: flip the named position, ignoring p0.
      const left = flipped.filter((i) => i !== 0 && i !== syndrome).length;
      const count = flipped.length === 2 ? 'Two flips were' : `${flipped.length} flips were`;
      if (!flipped.includes(syndrome)) {
        verdict = `${count} noticed but not fixed. Without the extra bit, the decoder would have "fixed" position ${syndrome}, an innocent bit, and made things worse.`;
      } else if (left === 0) {
        verdict = `${count} noticed but not fixed. One of them hit p0, so the plain (7,4) decoder would have fixed position ${syndrome} correctly here, but (8,4) cannot tell this apart from two flips in positions 1 to 7, so it plays safe.`;
      } else {
        verdict = `${count} noticed but not fixed. Without the extra bit, the decoder would have flipped position ${syndrome} back but left ${left} wrong ${left === 1 ? 'bit' : 'bits'} in, and trusted the result.`;
      }
      break;
    }
    case 'missed':
      verdict = `Read the data: ${decoded.join(' ')}. ${same ? 'It happens to match, but' : 'It is wrong:'} ${flipped.length} flips turned one code word into another, and the decoder cannot see that.`;
      break;
    default:
      verdict = `Read the data: ${decoded.join(' ')}${same ? ', which happens to be right' : `, but ${data.join(' ')} was sent`}. ${flipped.length} flips looked like one flip at position ${fixed}, so the "fix" made ${flipped.length + (flipped.includes(fixed) ? -1 : 1)} bits wrong. ${extended ? `(8,4) only promises to fix one flip and notice two, and ${flipped.length} is more than that.` : flipped.length === 2 ? 'The extra parity bit of (8,4) would have caught these two flips.' : 'Hamming(7,4) only promises to fix one flip.'}`;
  }
  steps.push({ kind: 'verdict', circle: -1, syndromeBits: checks, line: 7, note: verdict });

  return {
    ok: true,
    trace: { extended, data, sent, received, flips: flipped, checks, syndrome, overallEven, fixed, corrected, decoded, outcome, steps },
  };
}

/** The smallest number of places in which two different code words differ. */
export function minimumDistance(extended: boolean): number {
  const words = Array.from({ length: 16 }, (_, v) => {
    const word = encode([(v >> 3) & 1, (v >> 2) & 1, (v >> 1) & 1, v & 1]);
    return extended ? word : word.slice(1);
  });
  let best = Infinity;
  for (let a = 0; a < 16; a++)
    for (let b = a + 1; b < 16; b++) best = Math.min(best, words[a].filter((bit, i) => bit !== words[b][i]).length);
  return best;
}
