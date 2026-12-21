// Shell sort: insertion sort over gaps that shrink. Values a whole gap apart
// are sorted together first, so a value far from home gets there in a few
// long jumps instead of many single steps.

import type { Sources } from '../../dsa/code';
import { createRecorder, type Algorithm, type AuxRow } from '../../dsa/types';
import { joinPointers } from './pointers';

const LETTERS = 'ABCDEFGHIJKLMNOP';

/**
 * The row of boxes under the bars: the array again, with a letter under each
 * value saying which sub-list it belongs to for this gap. The sub-list being
 * worked on is drawn solid, the others faint.
 */
function subLists(a: number[], gap: number, options: { list?: number; active?: number[]; done?: boolean } = {}): AuxRow {
  const { list, active = [], done = false } = options;
  return {
    label:
      gap === 1
        ? 'Gap 1: the whole array is one list, so this pass is a plain insertion sort.'
        : `Gap ${gap}: the same letter means the same sub-list. Dashed boxes are the other sub-lists.`,
    cells: a.map((value, position) => ({
      value,
      sub: LETTERS[position % gap],
      state: done
        ? 'done'
        : active.includes(position)
          ? 'active'
          : list === undefined || position % gap === list
            ? 'idle'
            : 'dim',
    })),
  };
}

/** The positions of one sub-list, written out: "0, 4 and 8". */
function positionsOf(list: number, gap: number, n: number): string {
  const positions: number[] = [];
  for (let p = list; p < n; p += gap) positions.push(p);
  if (positions.length === 1) return `position ${positions[0]}`;
  return `positions ${positions.slice(0, -1).join(', ')} and ${positions[positions.length - 1]}`;
}

const sources: Sources = {
  python: `
def shell_sort(a):
    n = len(a)
    gap = n // 2  @@0
    while gap >= 1:  @@1
        for i in range(gap, n):  @@2
            j = i  @@3
            # insertion sort, but in steps of gap
            while j >= gap and a[j - gap] > a[j]:  @@4
                a[j - gap], a[j] = a[j], a[j - gap]  @@5
                j -= gap  @@5
        gap //= 2  @@6`,
  java: `
static void shellSort(int[] a) {
    int n = a.length;
    int gap = n / 2;  @@0
    while (gap >= 1) {  @@1
        for (int i = gap; i < n; i++) {  @@2
            int j = i;  @@3
            // insertion sort, but in steps of gap
            while (j >= gap && a[j - gap] > a[j]) {  @@4
                int t = a[j]; a[j] = a[j - gap]; a[j - gap] = t;  @@5
                j -= gap;  @@5
            }
        }
        gap /= 2;  @@6
    }
}`,
  cpp: `
void shellSort(vector<int>& a) {
    int n = a.size();
    int gap = n / 2;  @@0
    while (gap >= 1) {  @@1
        for (int i = gap; i < n; i++) {  @@2
            int j = i;  @@3
            // insertion sort, but in steps of gap
            while (j >= gap && a[j - gap] > a[j]) {  @@4
                swap(a[j - gap], a[j]);  @@5
                j -= gap;  @@5
            }
        }
        gap /= 2;  @@6
    }
}`,
  c: `
void shell_sort(int a[], int n) {
    int gap = n / 2;  @@0
    while (gap >= 1) {  @@1
        for (int i = gap; i < n; i++) {  @@2
            int j = i;  @@3
            // insertion sort, but in steps of gap
            while (j >= gap && a[j - gap] > a[j]) {  @@4
                int t = a[j]; a[j] = a[j - gap]; a[j - gap] = t;  @@5
                j -= gap;  @@5
            }
        }
        gap /= 2;  @@6
    }
}`,
};

export const shellSort: Algorithm = {
  id: 'shell-sort',
  name: 'Shell sort',
  aka: 'diminishing increment sort',
  group: 'Sorting',
  summary:
    'Insertion sort is slow because a value moves one place at a time. Shell sort first sorts values that are a wide gap apart, then shrinks the gap until it is 1.',
  // With halving gaps nobody has proved an average; on random input it measures about n^1.25.
  complexity: { best: 'O(n log n)', average: 'Depends on gaps', worst: 'O(n²)', space: 'O(1)', n: 'number of values' },
  stable: false,
  defaultValues: '62, 83, 18, 53, 7, 17, 95, 86, 47, 69, 25, 28',
  presets: [
    // Small values at the back travel home in a few long jumps.
    { label: 'Small values at the back', values: '83, 95, 62, 86, 71, 69, 53, 90, 7, 3, 5, 1' },
    // Large values at even positions, small ones at odd: gaps 4 and 2 never mix the two, so the last pass does everything.
    { label: 'Where halving fails', values: '50, 10, 60, 20, 70, 30, 80, 40' },
  ],
  howItWorks: [
    'Pick a gap, here half the length of the array. Values that are one gap apart form a sub-list. With a gap of 4 there are 4 sub-lists, woven through each other.',
    'Sort every sub-list with insertion sort. A swap moves a value a whole gap at once, so small values near the end reach the front in a few jumps.',
    'Halve the gap and do it again. The sub-lists are longer now, but the earlier passes left them nearly sorted, and insertion sort is fast on nearly sorted input.',
    'The last pass has a gap of 1. That is a plain insertion sort, so the result is always correct. The earlier passes only make it cheap.',
    'The running time depends on the gaps. With halving, as here, random input takes far fewer than n² steps, but on some inputs the time still grows like n². Try "Where halving fails": the gaps 4 and 2 never compare an even position with an odd one, so the last pass does all the work. Better gap lists exist, and nobody has proved which one is best.',
    'It is not stable: a long jump can carry a value past an equal one in a different sub-list.',
  ],
  pseudocode: [
    'gap ← n / 2',
    'while gap ≥ 1:',
    '  for i from gap to n − 1:',
    '    j ← i',
    '    while j ≥ gap and a[j − gap] > a[j]:',
    '      swap a[j − gap] and a[j],  j ← j − gap',
    '  gap ← gap / 2',
  ],
  sources,
  run(values) {
    const r = createRecorder(values);
    const { a } = r;
    const n = a.length;
    let gap = Math.floor(n / 2);
    // Two or three values start at gap 1, so there are no earlier passes to lean on.
    const firstGap = gap;

    if (gap < 1) {
      r.finish('One value on its own is already sorted.', 0);
      return r.steps;
    }
    r.snap({
      line: 0,
      aux: [subLists(a, gap)],
      note: `There are ${n} values, so the first gap is ${n} / 2 = ${gap}${n % 2 ? ', rounded down' : ''}.`,
    });

    while (gap >= 1) {
      r.snap({
        line: 1,
        aux: [subLists(a, gap)],
        note:
          gap === 1
            ? `Gap 1: every value is compared with its neighbour, so this pass is a plain insertion sort.${firstGap > 1 ? ' The earlier passes left it little to do.' : ''}`
            : `Gap ${gap}: values ${gap} places apart form a sub-list. That makes ${gap} sub-lists, lettered A to ${LETTERS[gap - 1]}. Sort each one by insertion.`,
      });

      for (let i = gap; i < n; i++) {
        const list = i % gap;
        let j = i;
        r.snap({
          pointers: { i },
          line: 3,
          aux: [subLists(a, gap, { list })],
          note:
            gap === 1
              ? `Take ${a[i]} at position ${i} and insert it into the sorted values on its left.`
              : `Take ${a[i]} at position ${i}. It is in sub-list ${LETTERS[list]}, which is ${positionsOf(list, gap, n)}.`,
        });
        while (j >= gap) {
          r.countComparison();
          const larger = a[j - gap] > a[j];
          const apart = gap === 1 ? 'its left-hand neighbour' : `the value ${gap} places to its left`;
          r.snap({
            compare: [j - gap, j],
            // At gap 1 the "j − gap" label would sit on the very next bar and overlap the j label on a
            // narrow screen. The yellow bar and the note already say it is the left-hand neighbour.
            pointers: joinPointers(gap === 1 ? { i, j } : { i, j, 'j − gap': j - gap }),
            line: 4,
            aux: [subLists(a, gap, { list, active: [j - gap, j] })],
            note: larger
              ? `Compare ${a[j]} with ${apart}, ${a[j - gap]}. ${a[j - gap]} is larger, so they are out of order.`
              : `Compare ${a[j]} with ${apart}, ${a[j - gap]}. ${a[j - gap]} is not larger, so ${a[j]} is in the right place ${gap === 1 ? 'among the values on its left' : 'in its sub-list'}.`,
          });
          if (!larger) break;
          r.swap(j - gap, j);
          j -= gap;
          r.snap({
            moved: [j, j + gap],
            pointers: { i, j },
            line: 5,
            aux: [subLists(a, gap, { list })],
            note:
              gap === 1
                ? `Swap: ${a[j]} moves one place left.`
                : `Swap: ${a[j]} jumps ${gap} places left in one move, from position ${j + gap} to ${j}.`,
          });
        }
      }

      const next = Math.floor(gap / 2);
      if (next >= 1) {
        r.snap({
          line: 6,
          aux: [subLists(a, gap)],
          note: `Every sub-list for gap ${gap} is sorted. Halve the gap: ${gap} / 2 = ${next}${gap % 2 ? ', rounded down' : ''}.`,
        });
      }
      gap = next;
    }

    for (let i = 0; i < n; i++) r.sorted.add(i);
    r.snap({
      line: 1,
      aux: [subLists(a, 1, { done: true })],
      note: 'The pass with gap 1 is finished. Halving 1 gives 0, so the loop stops. Gap 1 was a full insertion sort, so the array is sorted.',
    });
    return r.steps;
  },
};
