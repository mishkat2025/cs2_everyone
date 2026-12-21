// Radix sort, least significant digit first: deal the values into ten
// buckets by their last digit, collect the buckets in order, then do the
// same for the tens digit, the hundreds digit and so on.

import type { Sources } from '../../dsa/code';
import { cardName, createWorld, listOf, randomInt, type Card, type DistributionSort, type Mark } from './distribution';

const sources: Sources = {
  python: `
def radix_sort(a):
    if not a:
        return
    largest = max(a)
    place = 1  @@0
    while largest >= place:  @@1
        buckets = [[] for _ in range(10)]
        for x in a:  @@2
            d = (x // place) % 10  @@3
            buckets[d].append(x)  @@3
        k = 0
        for d in range(10):  @@4
            for x in buckets[d]:  @@5
                a[k] = x  @@5
                k += 1  @@5
        place *= 10  @@6`,
  java: `
static void radixSort(int[] a) {
    int n = a.length;
    if (n == 0) return;
    int largest = 0;
    for (int x : a) largest = Math.max(largest, x);
    int[][] bucket = new int[10][n];
    int place = 1;  @@0
    while (largest >= place) {  @@1
        int[] size = new int[10];
        for (int x : a) {  @@2
            int d = (x / place) % 10;  @@3
            bucket[d][size[d]++] = x;  @@3
        }
        int k = 0;
        for (int d = 0; d < 10; d++) {  @@4
            for (int j = 0; j < size[d]; j++) {  @@5
                a[k++] = bucket[d][j];  @@5
            }
        }
        place *= 10;  @@6
    }
}`,
  cpp: `
void radixSort(vector<int>& a) {
    if (a.empty()) return;
    int largest = *max_element(a.begin(), a.end());
    int place = 1;  @@0
    while (largest >= place) {  @@1
        vector<vector<int>> buckets(10);
        for (int x : a) {  @@2
            int d = (x / place) % 10;  @@3
            buckets[d].push_back(x);  @@3
        }
        int k = 0;
        for (int d = 0; d < 10; d++) {  @@4
            for (int x : buckets[d]) {  @@5
                a[k++] = x;  @@5
            }
        }
        place *= 10;  @@6
    }
}`,
  c: `
void radix_sort(int a[], int n) {
    if (n == 0) return;
    int largest = 0;
    for (int i = 0; i < n; i++) if (a[i] > largest) largest = a[i];
    int bucket[10][n];
    int place = 1;  @@0
    while (largest >= place) {  @@1
        int size[10] = {0};
        for (int i = 0; i < n; i++) {  @@2
            int d = (a[i] / place) % 10;  @@3
            bucket[d][size[d]++] = a[i];  @@3
        }
        int k = 0;
        for (int d = 0; d < 10; d++) {  @@4
            for (int j = 0; j < size[d]; j++) {  @@5
                a[k++] = bucket[d][j];  @@5
            }
        }
        place *= 10;  @@6
    }
}`,
};

/** What the digit at a place is called: ones, tens, hundreds. */
const placeName = (place: number) => (place === 1 ? 'ones' : place === 10 ? 'tens' : place === 100 ? 'hundreds' : `${place}s`);

/** "position 3" or "positions 3 to 5". */
const positions = (from: number, howMany: number) =>
  howMany === 1 ? `position ${from}` : howMany === 2 ? `positions ${from} and ${from + 1}` : `positions ${from} to ${from + howMany - 1}`;

/** How many decimal digits the largest value has. Zero has one. */
export const digitCount = (values: number[]) => String(Math.max(0, ...values)).length;

/** How many passes the sort makes: one per digit of the largest value, and none when every value is 0. */
export const passCount = (values: number[]) => (Math.max(0, ...values) === 0 ? 0 : digitCount(values));

export const radixSort: DistributionSort = {
  id: 'radix-sort',
  name: 'Radix sort',
  aka: 'LSD radix sort, digit sort',
  group: 'Sorting',
  summary:
    'Sorts numbers one digit at a time, starting with the last digit. Each pass deals the values into ten buckets and collects them again, and no two values are ever compared.',
  complexity: { best: 'O(d · (n + 10))', average: 'O(d · (n + 10))', worst: 'O(d · (n + 10))', space: 'O(n + 10)', n: 'number of values' },
  where: 'd = digits of largest',
  stable: true,
  defaultValues: '170, 45, 75, 90, 802, 24, 2, 66',
  limits: { count: 10, max: 999 },
  presets: [
    { label: 'Random', make: () => Array.from({ length: 8 }, () => randomInt(0, 999)) },
    { label: 'Different lengths', make: () => [randomInt(100, 999), randomInt(0, 9), randomInt(10, 99), randomInt(100, 999), randomInt(0, 9), randomInt(10, 99), randomInt(100, 999), randomInt(10, 99)] },
    { label: 'Two digits only', make: () => Array.from({ length: 9 }, () => randomInt(10, 99)) },
    { label: 'Same digits, mixed up', make: () => [321, 123, 312, 213, 132, 231] },
    { label: 'Same last digit', make: () => Array.from({ length: 8 }, () => randomInt(0, 99) * 10 + 7) },
  ],
  legend: [
    { className: 'bg-compare', label: 'Bucket in use' },
    { className: 'bg-swap', label: 'Just moved' },
    { className: 'bg-done', label: 'In final place' },
    { className: 'border border-line-strong bg-raised', label: 'Not sorted yet' },
  ],
  fact: (input) => ({ label: 'Passes (digits)', value: passCount(input) }),
  howItWorks: [
    'Look only at the last digit of every value. Deal the values, left to right, into ten buckets numbered 0 to 9. A value joins the back of the bucket for its digit.',
    'Collect the buckets in order, bucket 0 first, each one from front to back. The array is now sorted by its last digit.',
    'Do the same for the tens digit, then the hundreds digit. A short number counts as having zeros in front, so 45 is read as 045.',
    'Each pass is stable: values with the same digit keep the order they arrived in. That is why the work of the earlier passes survives. After the tens pass, values with the same tens digit are still in ones order.',
    'After the pass for the leftmost digit of the largest value, the array is sorted. With d digits there are d passes, and each one touches every value twice (into a bucket and back) and every bucket once.',
    'It beats n log n when the numbers are short. It needs keys that can be cut into digits, such as whole numbers or fixed-length strings.',
  ],
  pseudocode: [
    'place ← 1',
    'while largest value ≥ place:',
    '  for each x in a, from left to right:',
    '    d ← (x / place) mod 10,  add x to the back of bucket[d]',
    '  for d from 0 to 9:',
    '    move bucket[d] back into a, front first',
    '  place ← place × 10',
  ],
  sources,
  run(input) {
    const w = createWorld(input);
    const n = input.length;
    if (n === 0) return w.steps;
    const largest = Math.max(...input);
    const digits = digitCount(input);
    const buckets: { label: string; cards: Card[] }[] = Array.from({ length: 10 }, (_, d) => ({ label: String(d), cards: [] }));
    w.buckets = buckets;
    let place = 1;
    let pass = 0;

    w.snap({
      line: 0,
      digits,
      note:
        largest === 0
          ? 'Start with place = 1, the ones digit. Every value here is 0.'
          : `Start with place = 1, the ones digit. The largest value is ${largest}, which has ${digits} ${digits === 1 ? 'digit' : 'digits'}, so there will be ${digits} ${digits === 1 ? 'pass' : 'passes'}.`,
    });

    while (largest >= place) {
      pass++;
      const name = placeName(place);
      w.snap({
        line: 1,
        place,
        digits,
        note:
          pass === 1
            ? `Pass 1: ${largest} is at least ${place}, so deal the values into the buckets by their ${name} digit, underlined on each card.`
            : `Pass ${pass}: ${largest} is at least ${place}, so there is a ${name} digit to sort by. Values with the same ${name} digit will keep the order they have now.`,
      });

      // Deal the values into the buckets.
      for (let i = 0; i < n; i++) {
        const card = w.array[i]!;
        const d = Math.floor(card.value / place) % 10;
        buckets[d].cards.push(card);
        w.array[i] = undefined;
        w.move();
        // A value shorter than the place has no digit there. Every value, even 0, has a ones digit.
        const short = place > 1 && card.value < place;
        w.snap({
          line: 3,
          place,
          digits,
          marks: { [card.id]: 'moved' },
          pointers: { i },
          bucketMarks: { [d]: 'look' },
          note: short
            ? `${cardName(card)} has no ${name} digit, which counts as 0. It joins the back of bucket 0.`
            : `The ${name} digit of ${cardName(card)} is ${d}. It joins the back of bucket ${d}.`,
        });
      }

      // Collect the buckets in order.
      let k = 0;
      for (let d = 0; d < 10; d++) {
        const held = buckets[d].cards;
        if (held.length === 0) continue;
        const marks: Record<number, Mark> = {};
        const from = k;
        for (const card of held) {
          w.array[k] = card;
          w.values[k] = card.value;
          marks[card.id] = 'moved';
          k++;
          w.move();
        }
        const names = listOf(held.map(cardName));
        buckets[d].cards = [];
        w.snap({
          line: 5,
          place,
          digits,
          marks,
          bucketMarks: { [d]: 'look' },
          note:
            held.length === 1
              ? `Bucket ${d} holds ${names}. Move it back to ${positions(from, 1)}.`
              : `Bucket ${d} holds ${names}, in the order they arrived. Move them back to ${positions(from, held.length)} in that order.`,
        });
      }

      const sortedBy = pass === 1 ? 'last digit' : `last ${pass} digits`;
      w.snap({
        line: 6,
        place,
        digits,
        note: `The buckets are empty again and the array is sorted by its ${sortedBy}. Multiply place by 10: it is now ${place * 10}.`,
      });
      place *= 10;
    }

    w.snap({
      line: 1,
      digits,
      allCards: 'done',
      note:
        largest === 0
          ? 'The largest value is 0, which is less than place, so there is no digit to sort by. The array is already sorted.'
          : `place is ${place}, which is more than the largest value, ${largest}. No digits are left, so the array is sorted.`,
    });
    return w.steps;
  },
};
