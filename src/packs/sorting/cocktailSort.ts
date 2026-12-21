// Cocktail shaker sort: bubble sort that sweeps right, then left, then right
// again. Each sweep to the right parks the largest unsorted value at the back
// and each sweep to the left parks the smallest at the front.

import type { Sources } from '../../dsa/code';
import { createRecorder, type Algorithm } from '../../dsa/types';
import { joinPointers } from './pointers';

const sources: Sources = {
  python: `
def cocktail_sort(a):
    lo, hi = 0, len(a) - 1  @@0
    while lo < hi:  @@1
        swapped = False
        for j in range(lo, hi):  @@2
            if a[j] > a[j + 1]:  @@3
                a[j], a[j + 1] = a[j + 1], a[j]  @@4
                swapped = True  @@4
        hi -= 1  @@5
        if not swapped:  @@5
            break  @@5
        swapped = False
        for j in range(hi, lo, -1):  @@6
            if a[j - 1] > a[j]:  @@7
                a[j - 1], a[j] = a[j], a[j - 1]  @@8
                swapped = True  @@8
        lo += 1  @@9
        if not swapped:  @@9
            break  @@9`,
  java: `
static void cocktailSort(int[] a) {
    int lo = 0, hi = a.length - 1;  @@0
    while (lo < hi) {  @@1
        boolean swapped = false;
        for (int j = lo; j < hi; j++) {  @@2
            if (a[j] > a[j + 1]) {  @@3
                int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t;  @@4
                swapped = true;  @@4
            }
        }
        hi--;  @@5
        if (!swapped) break;  @@5
        swapped = false;
        for (int j = hi; j > lo; j--) {  @@6
            if (a[j - 1] > a[j]) {  @@7
                int t = a[j]; a[j] = a[j - 1]; a[j - 1] = t;  @@8
                swapped = true;  @@8
            }
        }
        lo++;  @@9
        if (!swapped) break;  @@9
    }
}`,
  cpp: `
void cocktailSort(vector<int>& a) {
    int lo = 0, hi = (int)a.size() - 1;  @@0
    while (lo < hi) {  @@1
        bool swapped = false;
        for (int j = lo; j < hi; j++) {  @@2
            if (a[j] > a[j + 1]) {  @@3
                swap(a[j], a[j + 1]);  @@4
                swapped = true;  @@4
            }
        }
        hi--;  @@5
        if (!swapped) break;  @@5
        swapped = false;
        for (int j = hi; j > lo; j--) {  @@6
            if (a[j - 1] > a[j]) {  @@7
                swap(a[j - 1], a[j]);  @@8
                swapped = true;  @@8
            }
        }
        lo++;  @@9
        if (!swapped) break;  @@9
    }
}`,
  c: `
void cocktail_sort(int a[], int n) {
    int lo = 0, hi = n - 1;  @@0
    while (lo < hi) {  @@1
        int swapped = 0;
        for (int j = lo; j < hi; j++) {  @@2
            if (a[j] > a[j + 1]) {  @@3
                int t = a[j]; a[j] = a[j + 1]; a[j + 1] = t;  @@4
                swapped = 1;  @@4
            }
        }
        hi--;  @@5
        if (!swapped) break;  @@5
        swapped = 0;
        for (int j = hi; j > lo; j--) {  @@6
            if (a[j - 1] > a[j]) {  @@7
                int t = a[j]; a[j] = a[j - 1]; a[j - 1] = t;  @@8
                swapped = 1;  @@8
            }
        }
        lo++;  @@9
        if (!swapped) break;  @@9
    }
}`,
};

export const cocktailSort: Algorithm = {
  id: 'cocktail-sort',
  name: 'Cocktail shaker sort',
  aka: 'bidirectional bubble sort, shaker sort',
  group: 'Sorting',
  summary:
    'Bubble sort that sweeps both ways. A sweep to the right carries the largest value to the back, then a sweep to the left carries the smallest to the front.',
  complexity: { best: 'O(n)', average: 'O(n²)', worst: 'O(n²)', space: 'O(1)', n: 'number of values' },
  stable: true,
  defaultValues: '34, 67, 12, 91, 56, 23, 78, 45, 5',
  presets: [
    // Bubble sort needs a pass for every place this value has to travel. One sweep to the left does it here.
    { label: 'Small value at the end', values: '12, 23, 34, 45, 56, 67, 78, 89, 5' },
  ],
  howItWorks: [
    'Keep two markers, lo and hi. Everything left of lo and right of hi is already in its final place.',
    'Sweep right from lo to hi, swapping neighbours that are out of order. The largest unsorted value ends up at hi, so hi moves one place left.',
    'Sweep left from hi to lo in the same way. The smallest unsorted value ends up at lo, so lo moves one place right.',
    'If a whole sweep makes no swaps, the middle part is already in order and the sort stops early.',
    'Plain bubble sort is slow when a small value sits near the end, because it moves left only one place per pass. Here a single sweep to the left carries it all the way home.',
    'It still compares only neighbours, so the worst case is n² like bubble sort. It is stable because equal neighbours are never swapped.',
  ],
  pseudocode: [
    'lo ← 0,  hi ← n − 1',
    'while lo < hi:',
    '  for j from lo to hi − 1:',
    '    if a[j] > a[j + 1]:',
    '      swap a[j] and a[j + 1]',
    '  hi ← hi − 1,  stop if the sweep made no swaps',
    '  for j from hi down to lo + 1:',
    '    if a[j − 1] > a[j]:',
    '      swap a[j − 1] and a[j]',
    '  lo ← lo + 1,  stop if the sweep made no swaps',
  ],
  sources,
  run(values) {
    const r = createRecorder(values);
    const { a } = r;
    const n = a.length;
    let lo = 0;
    let hi = n - 1;

    if (n > 1) {
      r.snap({
        range: [lo, hi],
        pointers: joinPointers({ lo, hi }),
        line: 0,
        note: `Nothing is in place yet, so the unsorted part runs from position ${lo} to position ${hi}.`,
      });
    }

    while (lo < hi) {
      // Sweep to the right: the largest unsorted value ends at hi.
      let swapped = false;
      r.snap({ range: [lo, hi], pointers: joinPointers({ lo, hi }), line: 2, note: `Sweep right from position ${lo} to ${hi}, carrying the largest value along.` });
      for (let j = lo; j < hi; j++) {
        r.countComparison();
        const outOfOrder = a[j] > a[j + 1];
        r.snap({
          compare: [j, j + 1],
          range: [lo, hi],
          pointers: joinPointers({ lo, hi, j }),
          line: 3,
          note: outOfOrder
            ? `${a[j]} is larger than ${a[j + 1]}, so they are out of order.`
            : `${a[j]} is not larger than ${a[j + 1]}, so they stay.`,
        });
        if (outOfOrder) {
          r.swap(j, j + 1);
          swapped = true;
          r.snap({ moved: [j, j + 1], range: [lo, hi], pointers: joinPointers({ lo, hi, j }), line: 4, note: `Swap them: ${a[j + 1]} moves right.` });
        }
      }
      r.sorted.add(hi);
      hi--;
      if (!swapped) {
        r.finish(`${a[hi + 1]} stays at position ${hi + 1}, and that sweep made no swaps, so everything is in order. The array is sorted.`, 5);
        return r.steps;
      }
      r.snap({
        range: [lo, hi],
        pointers: joinPointers({ lo, hi }),
        line: 5,
        note: `${a[hi + 1]} is the largest unsorted value, so position ${hi + 1} is final. Move hi left to ${hi}.`,
      });
      if (lo >= hi) break;

      // Sweep back to the left: the smallest unsorted value ends at lo.
      swapped = false;
      r.snap({ range: [lo, hi], pointers: joinPointers({ lo, hi }), line: 6, note: `Now sweep left from position ${hi} to ${lo}, carrying the smallest value along.` });
      for (let j = hi; j > lo; j--) {
        r.countComparison();
        const outOfOrder = a[j - 1] > a[j];
        r.snap({
          compare: [j - 1, j],
          range: [lo, hi],
          pointers: joinPointers({ lo, hi, j }),
          line: 7,
          note: outOfOrder
            ? `${a[j - 1]} is larger than ${a[j]}, so they are out of order.`
            : `${a[j - 1]} is not larger than ${a[j]}, so they stay.`,
        });
        if (outOfOrder) {
          r.swap(j - 1, j);
          swapped = true;
          r.snap({ moved: [j - 1, j], range: [lo, hi], pointers: joinPointers({ lo, hi, j }), line: 8, note: `Swap them: ${a[j - 1]} moves left.` });
        }
      }
      r.sorted.add(lo);
      lo++;
      if (!swapped) {
        r.finish(`${a[lo - 1]} stays at position ${lo - 1}, and that sweep made no swaps, so everything is in order. The array is sorted.`, 9);
        return r.steps;
      }
      r.snap({
        range: [lo, hi],
        pointers: joinPointers({ lo, hi }),
        line: 9,
        note: `${a[lo - 1]} is the smallest unsorted value, so position ${lo - 1} is final. Move lo right to ${lo}.`,
      });
    }

    r.finish(
      n > 1 ? 'lo and hi have met, so the one value left between them is in place too. The array is sorted.' : 'One value on its own is already sorted.',
      1,
    );
    return r.steps;
  },
};
