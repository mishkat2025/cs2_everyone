// Bucket sort: scatter the values into a few buckets by range, sort each
// small bucket with insertion sort, then read the buckets back in order.

import type { Sources } from '../../dsa/code';
import { cardName, createWorld, listOf, randomInt, type Card, type DistributionSort, type Mark } from './distribution';

/** Values run from 0 to LIMIT − 1. */
const LIMIT = 100;

/** How many values each bucket covers: LIMIT divided by the number of buckets, rounded up. */
export const bucketWidth = (buckets: number) => Math.ceil(LIMIT / buckets);

const sources: Sources = {
  python: `
def insertion_sort(b):
    for i in range(1, len(b)):
        j = i
        while j > 0 and b[j - 1] > b[j]:  @@5
            b[j - 1], b[j] = b[j], b[j - 1]  @@5
            j -= 1  @@5

def bucket_sort(a, buckets):
    # every value is from 0 to 99
    width = (100 + buckets - 1) // buckets  @@0
    bucket = [[] for _ in range(buckets)]  @@0
    for x in a:  @@1
        bucket[x // width].append(x)  @@2
    k = 0  @@3
    for b in bucket:  @@4
        insertion_sort(b)  @@5
        for x in b:  @@6
            a[k] = x  @@6
            k += 1  @@6`,
  java: `
static void insertionSort(int[] b, int n) {
    for (int i = 1; i < n; i++) {
        int j = i;
        while (j > 0 && b[j - 1] > b[j]) {  @@5
            int t = b[j]; b[j] = b[j - 1]; b[j - 1] = t;  @@5
            j--;  @@5
        }
    }
}

static void bucketSort(int[] a, int buckets) {
    int n = a.length;
    // every value is from 0 to 99
    int width = (100 + buckets - 1) / buckets;  @@0
    int[][] bucket = new int[buckets][n];  @@0
    int[] size = new int[buckets];  @@0
    for (int x : a) {  @@1
        int b = x / width;  @@2
        bucket[b][size[b]++] = x;  @@2
    }
    int k = 0;  @@3
    for (int b = 0; b < buckets; b++) {  @@4
        insertionSort(bucket[b], size[b]);  @@5
        for (int j = 0; j < size[b]; j++) {  @@6
            a[k++] = bucket[b][j];  @@6
        }
    }
}`,
  cpp: `
void insertionSort(vector<int>& b) {
    for (int i = 1; i < (int)b.size(); i++) {
        int j = i;
        while (j > 0 && b[j - 1] > b[j]) {  @@5
            swap(b[j - 1], b[j]);  @@5
            j--;  @@5
        }
    }
}

void bucketSort(vector<int>& a, int buckets) {
    // every value is from 0 to 99
    int width = (100 + buckets - 1) / buckets;  @@0
    vector<vector<int>> bucket(buckets);  @@0
    for (int x : a) {  @@1
        bucket[x / width].push_back(x);  @@2
    }
    int k = 0;  @@3
    for (vector<int>& b : bucket) {  @@4
        insertionSort(b);  @@5
        for (int x : b) {  @@6
            a[k++] = x;  @@6
        }
    }
}`,
  c: `
void insertion_sort(int b[], int n) {
    for (int i = 1; i < n; i++) {
        int j = i;
        while (j > 0 && b[j - 1] > b[j]) {  @@5
            int t = b[j]; b[j] = b[j - 1]; b[j - 1] = t;  @@5
            j--;  @@5
        }
    }
}

void bucket_sort(int a[], int n, int buckets) {
    if (n == 0) return;
    // every value is from 0 to 99
    int width = (100 + buckets - 1) / buckets;  @@0
    int bucket[buckets][n];  @@0
    int size[buckets];  @@0
    for (int b = 0; b < buckets; b++) size[b] = 0;  @@0
    for (int i = 0; i < n; i++) {  @@1
        int b = a[i] / width;  @@2
        bucket[b][size[b]++] = a[i];  @@2
    }
    int k = 0;  @@3
    for (int b = 0; b < buckets; b++) {  @@4
        insertion_sort(bucket[b], size[b]);  @@5
        for (int j = 0; j < size[b]; j++) {  @@6
            a[k++] = bucket[b][j];  @@6
        }
    }
}`,
};

/** "position 3", "positions 3 and 4" or "positions 3 to 5". */
const positions = (from: number, howMany: number) =>
  howMany === 1 ? `position ${from}` : howMany === 2 ? `positions ${from} and ${from + 1}` : `positions ${from} to ${from + howMany - 1}`;

/** The size of the fullest bucket for this input: the number the running time depends on. */
export function fullestBucket(values: number[], buckets: number): number {
  const width = bucketWidth(buckets);
  const sizes = new Array<number>(buckets).fill(0);
  for (const value of values) sizes[Math.floor(value / width)]++;
  return Math.max(0, ...sizes);
}

export const bucketSort: DistributionSort = {
  id: 'bucket-sort',
  name: 'Bucket sort',
  aka: 'bin sort',
  group: 'Sorting',
  summary:
    'Scatter the values into buckets that each cover a range, sort each small bucket, then read the buckets back in order. It is fast when the values are spread evenly.',
  complexity: { best: 'O(n + k)', average: 'O(n + k)', worst: 'O(n²)', space: 'O(n + k)', n: 'number of values' },
  where: 'k = buckets',
  stable: true,
  defaultValues: '42, 7, 93, 61, 28, 55, 19, 84, 47, 70, 33, 12',
  limits: { count: 12, max: LIMIT - 1 },
  option: { label: 'Buckets', help: 'From 1 to 8.', initial: 5, min: 1, max: 8 },
  presets: [
    { label: 'Random', make: () => Array.from({ length: 12 }, () => randomInt(0, 99)) },
    {
      label: 'Evenly spread',
      make: () => {
        // One value from every block of ten, in a mixed-up order.
        const list = Array.from({ length: 10 }, (_, block) => block * 10 + randomInt(0, 9));
        for (let i = list.length - 1; i > 0; i--) {
          const j = randomInt(0, i);
          [list[i], list[j]] = [list[j], list[i]];
        }
        return list;
      },
    },
    { label: 'All in one bucket', make: () => Array.from({ length: 9 }, () => randomInt(40, 44)) },
    { label: 'Already sorted', make: () => Array.from({ length: 10 }, () => randomInt(0, 99)).sort((x, y) => x - y) },
  ],
  legend: [
    { className: 'bg-compare', label: 'Looking at' },
    { className: 'bg-swap', label: 'Just moved' },
    { className: 'bg-done', label: 'In final place' },
    { className: 'border border-line-strong bg-raised', label: 'Not sorted yet' },
  ],
  fact: (input, option) => ({ label: 'Fullest bucket', value: fullestBucket(input, option) }),
  howItWorks: [
    'Cut the range of possible values, here 0 to 99, into equal slices and give each slice a bucket. With 5 buckets each one covers 20 values.',
    'Scatter: walk along the array and drop each value into the bucket for its slice. Dividing the value by the slice width gives the bucket number, so nothing is compared.',
    'Every value in one bucket is smaller than every value in the next bucket. The buckets are in order already, only their insides are not.',
    'Sort each bucket with insertion sort, which is quick on short lists. Then gather: copy the buckets back into the array, first bucket first.',
    'When the values are spread evenly, each bucket holds only a few values and the whole sort takes about n + k steps for n values and k buckets.',
    'When the values crowd into one bucket, that bucket is the whole problem again and insertion sort takes about n² steps. Try "All in one bucket", or set the number of buckets to 1.',
  ],
  pseudocode: [
    'make the empty buckets,  width ← 100 / buckets, rounded up',
    'for each x in a:',
    '  add x to the back of bucket[x / width]',
    'k ← 0',
    'for each bucket b, first to last:',
    '  sort b with insertion sort',
    '  for each x in b:  a[k] ← x,  k ← k + 1',
  ],
  sources,
  run(input, option = 5) {
    const w = createWorld(input);
    const n = input.length;
    if (n === 0 || !Number.isInteger(option) || option < 1) return w.steps;
    const count = option;
    const width = bucketWidth(count);
    const buckets: { label: string; range: string; cards: Card[] }[] = Array.from({ length: count }, (_, b) => ({
      label: String(b),
      range: `${b * width} to ${Math.min(LIMIT - 1, (b + 1) * width - 1)}`,
      cards: [],
    }));
    w.buckets = buckets;

    w.snap({
      line: 0,
      note:
        count === 1
          ? 'With 1 bucket, every value from 0 to 99 goes into the same bucket, so insertion sort will do all the work.'
          : `Make ${count} empty buckets. The values run from 0 to 99, so each bucket covers 100 / ${count} = ${width} values${LIMIT % count ? ', rounded up' : ''}.`,
    });

    // Scatter.
    for (let i = 0; i < n; i++) {
      const card = w.array[i]!;
      const b = Math.floor(card.value / width);
      buckets[b].cards.push(card);
      w.array[i] = undefined;
      w.move();
      w.snap({
        line: 2,
        marks: { [card.id]: 'moved' },
        pointers: { i },
        bucketMarks: { [b]: 'look' },
        note: `${card.value} / ${width} is ${b} when rounded down, so ${cardName(card)} goes into bucket ${b}, which holds ${buckets[b].range}.`,
      });
    }

    // Sort each bucket and gather it.
    const done: Record<number, Mark> = {};
    let k = 0;
    w.snap({ line: 3, pointers: { k }, note: 'Every value is in a bucket. Now empty the buckets in order, starting at position 0 of the array.' });

    for (let b = 0; b < count; b++) {
      const held = buckets[b].cards;
      if (held.length === 0) {
        // Once the array is full again, k points past its end, so the marker is left out.
        w.snap({
          line: 4,
          marks: done,
          pointers: k < n ? { k } : {},
          bucketMarks: { [b]: 'look' },
          note: `Bucket ${b} is empty, so there is nothing to sort or copy.`,
        });
        continue;
      }
      if (held.length === 1) {
        w.snap({
          line: 5,
          marks: { ...done, [held[0].id]: 'look' },
          pointers: { k },
          bucketMarks: { [b]: 'look' },
          note: `Bucket ${b} holds only ${cardName(held[0])}. One value on its own is already sorted.`,
        });
      }

      // Insertion sort inside the bucket. The front of the bucket is index 0.
      for (let i = 1; i < held.length; i++) {
        let j = i;
        while (j > 0) {
          w.compare();
          const larger = held[j - 1].value > held[j].value;
          const [front, back] = [cardName(held[j - 1]), cardName(held[j])];
          w.snap({
            line: 5,
            marks: { ...done, [held[j - 1].id]: 'look', [held[j].id]: 'look' },
            pointers: { k },
            bucketMarks: { [b]: 'look' },
            note: larger
              ? `Insertion sort in bucket ${b}: ${front} is larger than ${back}, so ${back} must move towards the front.`
              : `Insertion sort in bucket ${b}: ${front} is not larger than ${back}, so ${back} stays where it is.`,
          });
          if (!larger) break;
          [held[j - 1], held[j]] = [held[j], held[j - 1]];
          j--;
          w.move();
          w.snap({
            line: 5,
            marks: { ...done, [held[j].id]: 'moved', [held[j + 1].id]: 'moved' },
            pointers: { k },
            bucketMarks: { [b]: 'look' },
            note: `Swap them: ${cardName(held[j])} is now ahead of ${cardName(held[j + 1])}.`,
          });
        }
      }

      // Gather: copy the sorted bucket back into the array.
      const from = k;
      const names = listOf(held.map(cardName));
      for (const card of held) {
        w.array[k] = card;
        w.values[k] = card.value;
        done[card.id] = 'done';
        k++;
        w.move();
      }
      buckets[b].cards = [];
      const final = held.length === 1 ? 'That position is final' : 'Those positions are final';
      w.snap({
        line: 6,
        marks: { ...done },
        pointers: k < n ? { k } : {},
        bucketMarks: { [b]: 'look' },
        note: `Bucket ${b} is sorted. Copy ${names} back to ${positions(from, held.length)}. ${
          k < n ? `${final}, because every later bucket holds larger values.` : `${final}, and the array is full again.`
        }`,
      });
    }

    w.snap({ line: 4, allCards: 'done', note: 'Every bucket has been emptied in order, so the array is sorted.' });
    return w.steps;
  },
};
