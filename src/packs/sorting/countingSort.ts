// Counting sort: no value is ever compared with another. Count how often
// each value appears, turn the counts into positions, then put every value
// straight into its place.

import type { Sources } from '../../dsa/code';
import { cardName, createWorld, randomInt, type DistributionSort, type Mark } from './distribution';

const sources: Sources = {
  python: `
def counting_sort(a):
    if not a:
        return
    k = max(a)  @@0
    count = [0] * (k + 1)  @@0
    for x in a:  @@1
        count[x] += 1  @@2
    # count[v] becomes how many values are v or smaller
    for v in range(1, k + 1):  @@3
        count[v] += count[v - 1]  @@4
    out = [0] * len(a)
    # backwards, so equal values keep their order
    for i in range(len(a) - 1, -1, -1):  @@5
        count[a[i]] -= 1  @@6
        out[count[a[i]]] = a[i]  @@7
    a[:] = out  @@8`,
  java: `
static void countingSort(int[] a) {
    int n = a.length;
    if (n == 0) return;
    int k = 0;  @@0
    for (int x : a) k = Math.max(k, x);  @@0
    int[] count = new int[k + 1];  @@0
    for (int x : a) {  @@1
        count[x]++;  @@2
    }
    // count[v] becomes how many values are v or smaller
    for (int v = 1; v <= k; v++) {  @@3
        count[v] += count[v - 1];  @@4
    }
    int[] out = new int[n];
    // backwards, so equal values keep their order
    for (int i = n - 1; i >= 0; i--) {  @@5
        count[a[i]]--;  @@6
        out[count[a[i]]] = a[i];  @@7
    }
    System.arraycopy(out, 0, a, 0, n);  @@8
}`,
  cpp: `
void countingSort(vector<int>& a) {
    int n = a.size();
    if (n == 0) return;
    int k = *max_element(a.begin(), a.end());  @@0
    vector<int> count(k + 1, 0);  @@0
    for (int x : a) {  @@1
        count[x]++;  @@2
    }
    // count[v] becomes how many values are v or smaller
    for (int v = 1; v <= k; v++) {  @@3
        count[v] += count[v - 1];  @@4
    }
    vector<int> out(n);
    // backwards, so equal values keep their order
    for (int i = n - 1; i >= 0; i--) {  @@5
        count[a[i]]--;  @@6
        out[count[a[i]]] = a[i];  @@7
    }
    a = out;  @@8
}`,
  c: `
void counting_sort(int a[], int n) {
    if (n == 0) return;
    int k = 0;  @@0
    for (int i = 0; i < n; i++) if (a[i] > k) k = a[i];  @@0
    int *count = calloc(k + 1, sizeof(int));  @@0
    for (int i = 0; i < n; i++) {  @@1
        count[a[i]]++;  @@2
    }
    // count[v] becomes how many values are v or smaller
    for (int v = 1; v <= k; v++) {  @@3
        count[v] += count[v - 1];  @@4
    }
    int *out = malloc(n * sizeof(int));
    // backwards, so equal values keep their order
    for (int i = n - 1; i >= 0; i--) {  @@5
        count[a[i]]--;  @@6
        out[count[a[i]]] = a[i];  @@7
    }
    memcpy(a, out, n * sizeof(int));  @@8
    free(count);
    free(out);
}`,
};

const TITLE_TALLY = 'count: how many times each value appears';
const TITLE_TOTALS = 'count: how many values are this or smaller';
const TITLE_PLACES = 'count: take 1 off to get the next output position';

const are = (n: number) => `${n} ${n === 1 ? 'value is' : 'values are'}`;

export const countingSort: DistributionSort = {
  id: 'counting-sort',
  name: 'Counting sort',
  group: 'Sorting',
  summary:
    'Sorts small whole numbers without comparing them. It counts how often each value appears, turns the counts into positions and drops every value straight into its place.',
  complexity: { best: 'O(n + k)', average: 'O(n + k)', worst: 'O(n + k)', space: 'O(n + k)', n: 'number of values' },
  where: 'k = largest value',
  stable: true,
  defaultValues: '3, 1, 4, 1, 5, 2, 3, 0, 3, 1',
  limits: { count: 12, max: 15 },
  presets: [
    { label: 'Small range', make: () => Array.from({ length: 10 }, () => randomInt(0, 5)) },
    { label: 'Three different values', make: () => Array.from({ length: 10 }, () => randomInt(1, 3)) },
    {
      label: 'One large value',
      make: () => {
        const list = Array.from({ length: 7 }, () => randomInt(0, 2));
        list.splice(randomInt(0, 7), 0, 15);
        return list;
      },
    },
    { label: 'Already sorted', make: () => Array.from({ length: 10 }, () => randomInt(0, 6)).sort((x, y) => x - y) },
  ],
  legend: [
    { className: 'bg-compare', label: 'Looking at' },
    { className: 'bg-swap', label: 'Just changed' },
    { className: 'bg-done', label: 'In final place' },
    { className: 'border border-line-strong bg-raised', label: 'Not sorted yet' },
  ],
  fact: (input) => ({ label: 'Count cells (k + 1)', value: Math.max(0, ...input) + 1 }),
  howItWorks: [
    'It only works on whole numbers from a small range, here 0 to k, where k is the largest value. The values are used as positions in a second array called count.',
    'First pass: walk along the array and add 1 to count[x] for every value x. Now count[x] says how many times x appears.',
    'Second pass: add each count to the one before it. Now count[v] says how many values are v or smaller, which is the position just after the last v in the sorted order.',
    'Third pass: walk the array backwards. For each value, take 1 off its count and put the value at that position of the output.',
    'Going backwards keeps equal values in their original order, so the sort is stable. The small letters on repeated values let you check this.',
    'No value is compared with another, so the n log n limit of comparison sorts does not apply. The cost is n + k steps and a count array of k + 1 cells, which is wasteful when k is much larger than n.',
  ],
  pseudocode: [
    'k ← largest value,  count[0 .. k] ← all 0',
    'for each x in a:',
    '  count[x] ← count[x] + 1',
    'for v from 1 to k:',
    '  count[v] ← count[v] + count[v − 1]',
    'for i from n − 1 down to 0:',
    '  count[a[i]] ← count[a[i]] − 1',
    '  out[count[a[i]]] ← a[i]',
    'copy out back into a',
  ],
  sources,
  run(input) {
    const w = createWorld(input);
    const n = input.length;
    if (n === 0) return w.steps;
    const k = Math.max(...input);
    const count: number[] = new Array(k + 1).fill(0);
    const output = new Array<(typeof w.cards)[number] | undefined>(n).fill(undefined);
    w.counts = { title: TITLE_TALLY, cells: count, scale: n };
    w.output = output;

    w.snap({
      line: 0,
      note:
        k === 0
          ? 'The largest value is 0, so count gets 1 cell, numbered 0. It starts at 0.'
          : `The largest value is ${k}, so count gets ${k + 1} cells, numbered 0 to ${k}. Every cell starts at 0.`,
    });

    // Pass 1: tally.
    for (let i = 0; i < n; i++) {
      const x = input[i];
      count[x]++;
      w.snap({
        line: 2,
        marks: { [i]: 'look' },
        pointers: { i },
        countMarks: { [x]: 'moved' },
        note: `a[${i}] is ${x}. Add 1 to count[${x}], which is now ${count[x]}.`,
      });
    }

    // Pass 2: running totals.
    w.counts.title = TITLE_TOTALS;
    for (let v = 1; v <= k; v++) {
      const before = count[v];
      count[v] += count[v - 1];
      w.snap({
        line: 4,
        countMarks: { [v - 1]: 'look', [v]: 'moved' },
        note: `count[${v}] becomes ${before} + ${count[v - 1]} = ${count[v]}: ${are(count[v])} ${v} or smaller.`,
      });
    }

    // Pass 3: place the values, last one first.
    w.counts.title = TITLE_PLACES;
    const placed: Record<number, Mark> = {};
    for (let i = n - 1; i >= 0; i--) {
      const x = input[i];
      const card = w.cards[i];
      count[x]--;
      const position = count[x];
      w.snap({
        line: 6,
        marks: { ...placed, [card.id]: 'look' },
        pointers: { i },
        countMarks: { [x]: 'moved' },
        note: `a[${i}] is ${x}. count[${x}] was ${position + 1}, so take 1 off: ${position + 1} − 1 = ${position}. That is the output position for ${cardName(card)}.`,
      });
      w.array[i] = undefined;
      output[position] = card;
      w.move();
      // Equal values still to come are further left in the array; they land just before this one.
      const waiting = input.slice(0, i).filter((value) => value === x).length;
      w.snap({
        line: 7,
        marks: { ...placed, [card.id]: 'moved' },
        pointers: { i },
        outputPointers: { [`count[${x}]`]: position },
        countMarks: { [x]: 'look' },
        note:
          `Put ${cardName(card)} at position ${position} of the output.` +
          (waiting === 0
            ? ''
            : waiting === 1
              ? ` The other ${x}, further left in the array, will land just before it, so equal values keep their order.`
              : ` The ${waiting} other ${x}s, further left in the array, will land just before it, so equal values keep their order.`),
      });
      placed[card.id] = 'done';
    }

    // Copy the output back.
    for (let i = 0; i < n; i++) {
      w.array[i] = output[i];
      w.values[i] = output[i]!.value;
      output[i] = undefined;
    }
    w.move(n);
    w.snap({
      line: 8,
      allCards: 'moved',
      note: n === 1 ? 'The output is full. Copy its one value back into the array.' : `The output is full. Copy all ${n} values back into the array.`,
    });
    w.snap({
      line: 8,
      allCards: 'done',
      note: 'Every value is in its final position. The array is sorted, and no two values were ever compared with each other.',
    });
    return w.steps;
  },
};
