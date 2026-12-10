// Longest increasing subsequence, the O(n²) way: for every position, the
// longest run of rising values that ends there, built by looking back at every
// earlier position. Each position remembers its best predecessor, and the
// answer is read back through those links from the end of the longest run.

export const MAX_LIS = 12;
export const MAX_LIS_VALUE = 99;

export interface LisStep {
  note: string;
  line: number;
  /** Length of the longest rising run ending at each position (null before it is set). */
  len: (number | null)[];
  /** The position each run comes after: its best predecessor, or -1 for none. */
  prev: (number | null)[];
  /** The position being worked out, and the earlier position it is compared with. */
  i?: number;
  j?: number;
  /** Whether a[j] < a[i], when they are being compared. */
  smaller?: boolean;
  /** Whether this comparison gave position i a longer run. */
  improved?: boolean;
  /** Positions of the answer found so far by the walk back, in order. */
  chain: number[];
}

export interface LisTrace {
  values: number[];
  len: number[];
  prev: number[];
  /** Positions of the longest increasing subsequence, in order. */
  positions: number[];
  steps: LisStep[];
}

export const lisPseudocode = [
  'for i from 0 to n-1: len[i] = 1;  prev[i] = none',
  'for i from 1 to n-1:',
  '  for j from 0 to i-1:',
  '    if a[j] < a[i] and len[j] + 1 > len[i]:',
  '      len[i] = len[j] + 1;  prev[i] = j',
  'end = the position with the largest len',
  'while end is not none: put a[end] in front of the answer;  end = prev[end]',
  'return the answer',
];

/** Works out the longest increasing subsequence of the values, recording every step. */
export function runLis(values: number[]): LisTrace {
  const n = values.length;
  const len: (number | null)[] = Array<number | null>(n).fill(1);
  const prev: (number | null)[] = Array<number | null>(n).fill(-1);
  const steps: LisStep[] = [];
  const a = values;

  steps.push({
    note: `Every value on its own is a rising run of length 1, so start with len = 1 everywhere and no predecessor.`,
    line: 0,
    len: [...len],
    prev: [...prev],
    chain: [],
  });

  for (let i = 1; i < n; i++) {
    for (let j = 0; j < i; j++) {
      const smaller = a[j] < a[i];
      const through = len[j]! + 1;
      const improved = smaller && through > len[i]!;
      let note: string;
      if (!smaller) {
        note = `${a[j]} is not smaller than ${a[i]}, so a rising run cannot go from position ${j} to position ${i}.`;
      } else if (improved) {
        note = `${a[j]} < ${a[i]}, and the run ending at ${a[j]} has length ${len[j]}. Adding ${a[i]} makes ${through}, longer than ${len[i]}: now len[${i}] = ${through}, coming after position ${j}.`;
        len[i] = through;
        prev[i] = j;
      } else {
        note = `${a[j]} < ${a[i]}, but going through ${a[j]} gives ${len[j]} + 1 = ${through}, no longer than the ${len[i]} already found.`;
      }
      steps.push({ note, line: improved ? 4 : 3, len: [...len], prev: [...prev], i, j, smaller, improved, chain: [] });
    }
  }

  const finalLen = len.map((value) => value!);
  const finalPrev = prev.map((value) => value!);
  const longest = Math.max(...finalLen);
  let end = finalLen.indexOf(longest);
  steps.push({
    note: `Every position is done. The longest run has length ${longest} and ends at position ${end}, value ${a[end]}. Follow the links back from there.`,
    line: 5,
    len: [...len],
    prev: [...prev],
    i: end,
    chain: [],
  });

  const chain: number[] = [];
  while (end !== -1) {
    chain.unshift(end);
    const before = finalPrev[end];
    steps.push({
      note:
        before === -1
          ? `${a[end]} at position ${end} has no predecessor: it starts the run. Put it in front.`
          : `Put ${a[end]} in front of the answer. It came after position ${before}, value ${a[before]}, so go there next.`,
      line: 6,
      len: [...len],
      prev: [...prev],
      i: end,
      chain: [...chain],
    });
    end = before;
  }

  steps.push({
    note: `Read forwards, the longest increasing subsequence is ${chain.map((k) => a[k]).join(', ')}: ${chain.length} value${chain.length === 1 ? '' : 's'}.`,
    line: 7,
    len: [...len],
    prev: [...prev],
    chain: [...chain],
  });

  return { values, len: finalLen, prev: finalPrev, positions: chain, steps };
}
