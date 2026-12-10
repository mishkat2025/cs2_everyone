// Prefix sums: prefix[i] is the sum of the first i values. Once the table is
// built, the sum of any stretch of the array is one subtraction.

import type { Sources } from '../../dsa/code';
import { show, type Range } from './parse';

export interface PrefixStep {
  /** Building the table, or answering one of the questions. */
  phase: 'build' | 'query';
  /** How many cells of the prefix table are filled in after this step. */
  filled: number;
  /** While building: the cell of the prefix table just written. */
  writing?: number;
  /** While answering: which question (an index into the answers), and how far through it we are. */
  query?: number;
  stage?: 'ask' | 'whole' | 'answer';
  /** How many questions are answered after this step. */
  answered: number;
  note: string;
  line: number;
}

export interface PrefixAnswer extends Range {
  /** The sum of a[low] ... a[high]. */
  sum: number;
  /** The two table cells it was read from. */
  upper: number;
  lower: number;
}

export interface PrefixTrace {
  values: number[];
  /** One longer than the values: prefix[0] = 0 and prefix[i] = a[0] + ... + a[i − 1]. */
  prefix: number[];
  answers: PrefixAnswer[];
  steps: PrefixStep[];
}

export const prefixPseudocode = [
  'prefix[0] ← 0',
  'for i from 0 to n − 1:',
  '  prefix[i + 1] ← prefix[i] + a[i]',
  'sum(low, high):',
  '  return prefix[high + 1] − prefix[low]',
];

export const prefixSources: Sources = {
  python: `
def build_prefix(a):
    prefix = [0] * (len(a) + 1)  @@0
    for i in range(len(a)):  @@1
        prefix[i + 1] = prefix[i] + a[i]  @@2
    return prefix

# The sum of a[low] ... a[high], both ends included.
def range_sum(prefix, low, high):  @@3
    return prefix[high + 1] - prefix[low]  @@4`,
  java: `
static int[] buildPrefix(int[] a) {
    int[] prefix = new int[a.length + 1];  // prefix[0] is 0  @@0
    for (int i = 0; i < a.length; i++) {  @@1
        prefix[i + 1] = prefix[i] + a[i];  @@2
    }
    return prefix;
}

// The sum of a[low] ... a[high], both ends included.
static int rangeSum(int[] prefix, int low, int high) {  @@3
    return prefix[high + 1] - prefix[low];  @@4
}`,
  cpp: `
vector<int> buildPrefix(const vector<int>& a) {
    vector<int> prefix(a.size() + 1, 0);  @@0
    for (int i = 0; i < (int)a.size(); i++) {  @@1
        prefix[i + 1] = prefix[i] + a[i];  @@2
    }
    return prefix;
}

// The sum of a[low] ... a[high], both ends included.
int rangeSum(const vector<int>& prefix, int low, int high) {  @@3
    return prefix[high + 1] - prefix[low];  @@4
}`,
  c: `
// prefix must have room for n + 1 numbers.
void build_prefix(const int a[], int n, int prefix[]) {
    prefix[0] = 0;  @@0
    for (int i = 0; i < n; i++) {  @@1
        prefix[i + 1] = prefix[i] + a[i];  @@2
    }
}

// The sum of a[low] ... a[high], both ends included.
int range_sum(const int prefix[], int low, int high) {  @@3
    return prefix[high + 1] - prefix[low];  @@4
}`,
};

/** In a sum, a negative number is easier to read in brackets: 5 + (−3). */
const term = (value: number) => (value < 0 ? `(${show(value)})` : show(value));

/** Builds the prefix table for the values, then answers each range question from it. */
export function runPrefixSums(values: number[], ranges: Range[]): PrefixTrace {
  const a = [...values];
  const n = a.length;
  const prefix = [0];
  const steps: PrefixStep[] = [];
  const answers: PrefixAnswer[] = [];

  steps.push({
    phase: 'build',
    filled: 1,
    writing: 0,
    answered: 0,
    line: 0,
    note: 'The table has one more cell than the array. prefix[0] is the sum of no values at all, which is 0.',
  });
  for (let i = 0; i < n; i++) {
    prefix.push(prefix[i] + a[i]);
    steps.push({
      phase: 'build',
      filled: i + 2,
      writing: i + 1,
      answered: 0,
      line: 2,
      note: `prefix[${i + 1}] = prefix[${i}] + a[${i}] = ${show(prefix[i])} + ${term(a[i])} = ${show(prefix[i + 1])}. ${
        i === 0 ? 'That is just the first value.' : `That is the sum of the first ${i + 1} values.`
      }`,
    });
  }

  // A range that does not fit the array is skipped rather than read outside the table.
  const valid = ranges.filter(
    ({ low, high }) => Number.isInteger(low) && Number.isInteger(high) && low >= 0 && high < n && low <= high,
  );
  for (const { low, high } of valid) {
    answers.push({ low, high, sum: prefix[high + 1] - prefix[low], upper: high + 1, lower: low });
  }

  answers.forEach(({ low, high, sum }, query) => {
    const count = high - low + 1;
    const where = low === high ? `position ${low}` : `positions ${low} to ${high}`;
    const shared = { phase: 'query' as const, filled: n + 1, query };
    steps.push({
      ...shared,
      stage: 'ask',
      answered: query,
      line: 3,
      note:
        count === 1
          ? `Question: what is the sum of ${where}? It is a single value, but the table answers it the same way as any other range.`
          : `Question: what is the sum of ${where}? Adding them one by one would take ${count - 1} addition${count === 2 ? '' : 's'}.`,
    });
    steps.push({
      ...shared,
      stage: 'whole',
      answered: query,
      line: 4,
      note: `prefix[${high + 1}] = ${show(prefix[high + 1])} is the sum of everything from position 0 up to ${high}. ${
        low === 0 ? 'The range starts at position 0, so nothing extra is in it.' : `That is too much: it also counts ${low === 1 ? 'position 0' : `positions 0 to ${low - 1}`}.`
      }`,
    });
    steps.push({
      ...shared,
      stage: 'answer',
      answered: query + 1,
      line: 4,
      note: `${
        low === 0
          ? 'prefix[0] = 0, because nothing comes before position 0.'
          : `prefix[${low}] = ${show(prefix[low])} is the sum of the part before position ${low}.`
      } Take it away: ${show(prefix[high + 1])} − ${term(prefix[low])} = ${show(sum)}. One subtraction, however long the range is.`,
    });
  });

  return { values: a, prefix, answers, steps };
}
