// Comb sort: bubble sort that compares values a gap apart. The gap starts as
// wide as the array and shrinks by a factor of 1.3 each pass, so small values
// stuck near the end are thrown most of the way home early on.

import type { Sources } from '../../dsa/code';
import { createRecorder, type Algorithm } from '../../dsa/types';

/** The next gap: the old one divided by 1.3 and rounded down, in whole-number arithmetic so every language agrees. */
export const shrink = (gap: number) => Math.max(1, Math.floor((gap * 10) / 13));

const sources: Sources = {
  python: `
def comb_sort(a):
    n = len(a)
    gap = n  @@0
    done = False  @@0
    while not done:  @@1
        # gap / 1.3 in whole numbers, never below 1
        gap = max(1, gap * 10 // 13)  @@2
        if gap == 1:  @@3
            done = True  @@3
        for i in range(n - gap):  @@4
            if a[i] > a[i + gap]:  @@5
                a[i], a[i + gap] = a[i + gap], a[i]  @@6
                done = False  @@6`,
  java: `
static void combSort(int[] a) {
    int n = a.length;
    int gap = n;  @@0
    boolean done = false;  @@0
    while (!done) {  @@1
        // gap / 1.3 in whole numbers, never below 1
        gap = Math.max(1, gap * 10 / 13);  @@2
        if (gap == 1) done = true;  @@3
        for (int i = 0; i + gap < n; i++) {  @@4
            if (a[i] > a[i + gap]) {  @@5
                int t = a[i]; a[i] = a[i + gap]; a[i + gap] = t;  @@6
                done = false;  @@6
            }
        }
    }
}`,
  cpp: `
void combSort(vector<int>& a) {
    int n = a.size();
    int gap = n;  @@0
    bool done = false;  @@0
    while (!done) {  @@1
        // gap / 1.3 in whole numbers, never below 1
        gap = max(1, gap * 10 / 13);  @@2
        if (gap == 1) done = true;  @@3
        for (int i = 0; i + gap < n; i++) {  @@4
            if (a[i] > a[i + gap]) {  @@5
                swap(a[i], a[i + gap]);  @@6
                done = false;  @@6
            }
        }
    }
}`,
  c: `
void comb_sort(int a[], int n) {
    int gap = n;  @@0
    int done = 0;  @@0
    while (!done) {  @@1
        // gap / 1.3 in whole numbers, never below 1
        gap = gap * 10 / 13;  @@2
        if (gap < 1) gap = 1;  @@2
        if (gap == 1) done = 1;  @@3
        for (int i = 0; i + gap < n; i++) {  @@4
            if (a[i] > a[i + gap]) {  @@5
                int t = a[i]; a[i] = a[i + gap]; a[i + gap] = t;  @@6
                done = 0;  @@6
            }
        }
    }
}`,
};

export const combSort: Algorithm = {
  id: 'comb-sort',
  name: 'Comb sort',
  group: 'Sorting',
  summary:
    'Bubble sort with a gap. It compares values far apart first and divides the gap by 1.3 each pass, which clears out the small values that bubble sort leaves stuck near the end.',
  // No average has been proved. Measured on random input it grows like n log n.
  complexity: { best: 'O(n log n)', average: 'About n log n', worst: 'O(n²)', space: 'O(1)', n: 'number of values' },
  stable: false,
  defaultValues: '71, 34, 56, 8, 45, 67, 23, 91, 12, 5',
  presets: [
    // Three turtles: the wide gaps throw them most of the way to the front in the first passes.
    { label: 'Small values at the end', values: '45, 56, 67, 78, 89, 95, 99, 8, 5, 2' },
  ],
  howItWorks: [
    'Bubble sort only swaps neighbours. A small value near the end, called a turtle, crawls left one place per pass and makes the whole sort slow.',
    'Comb sort compares a[i] with a[i + gap] instead. The gap starts at the length of the array, and each pass divides it by 1.3 and rounds down.',
    'With a wide gap, one swap throws a turtle most of the way to the front. By the time the gap is small, no value is far from its final place.',
    'When the gap reaches 1 the passes are plain bubble sort. They repeat until one makes no swaps, and that proves the array is sorted.',
    'The shrink factor 1.3 was found by experiment: a larger factor leaves too many turtles, a smaller one wastes passes.',
    'The proven worst case is still n², and nobody has proved its average. Measured on random input it grows like n log n. It is not stable, because a long swap can jump a value over an equal one.',
  ],
  pseudocode: [
    'gap ← n,  done ← false',
    'while not done:',
    '  gap ← gap / 1.3, rounded down, but at least 1',
    '  if gap = 1: done ← true',
    '  for i from 0 to n − 1 − gap:',
    '    if a[i] > a[i + gap]:',
    '      swap a[i] and a[i + gap],  done ← false',
  ],
  sources,
  run(values) {
    const r = createRecorder(values);
    const { a } = r;
    const n = a.length;
    if (n < 2) {
      r.finish('One value on its own is already sorted.', 0);
      return r.steps;
    }

    let gap = n;
    let done = false;
    let pass = 0;
    r.snap({ line: 0, note: `Start with the gap as wide as the array: ${gap}. The first pass will shrink it before comparing anything.` });

    while (!done) {
      pass++;
      const before = gap;
      gap = shrink(gap);
      r.snap({
        line: 2,
        note:
          before === 1
            ? 'The gap is already 1 and cannot go lower. The last pass made a swap, so run another.'
            : `Shrink the gap: ${before} / 1.3 = ${(before / 1.3).toFixed(2)}, which rounds down to ${gap}. Pass ${pass} compares values ${gap} ${gap === 1 ? 'place' : 'places'} apart.`,
      });
      if (gap === 1) {
        done = true;
        r.snap({
          line: 3,
          note: 'With a gap of 1 this pass is a bubble sort pass. If it makes no swaps, the array is sorted.',
        });
      }

      for (let i = 0; i + gap < n; i++) {
        r.countComparison();
        const outOfOrder = a[i] > a[i + gap];
        r.snap({
          compare: [i, i + gap],
          pointers: { i, 'i+gap': i + gap },
          line: 5,
          note: outOfOrder
            ? `${a[i]} is larger than ${a[i + gap]}, which is ${gap} ${gap === 1 ? 'place' : 'places'} to its right, so they are out of order.`
            : `${a[i]} is not larger than ${a[i + gap]}, which is ${gap} ${gap === 1 ? 'place' : 'places'} to its right, so they stay.`,
        });
        if (outOfOrder) {
          r.swap(i, i + gap);
          done = false;
          r.snap({
            moved: [i, i + gap],
            pointers: { i, 'i+gap': i + gap },
            line: 6,
            note:
              gap === 1
                ? `Swap them: ${a[i]} moves one place left. A swap happened, so done is false again and one more pass is needed.`
                : `Swap them: ${a[i]} jumps ${gap} places left and ${a[i + gap]} jumps ${gap} places right.`,
          });
        }
      }
    }

    r.finish('A pass with a gap of 1 made no swaps, so every value is in its final position. The array is sorted.', 1);
    return r.steps;
  },
};
