// Two array techniques that replace a loop inside a loop with one pass:
// two pointers (a pair with a given sum in a sorted array) and the sliding
// window (the largest sum of k neighbours). Both are drawn on the bars.

import { createRecorder, type Algorithm, type AuxRow } from '../../dsa/types';

/* ---------- Two pointers ---------- */

/**
 * The little sum shown under the bars: a[left] + a[right] next to the target.
 * Every step has one, so the boxes keep their place while the run plays.
 * Before the first sum it shows "?", and once the pointers meet it says so.
 */
function sumRow(left: number, right: number, target: number, when: 'before' | 'adding' | 'met' = 'adding'): AuxRow {
  const sum = left + right;
  const found = when === 'adding' && sum === target;
  // The value boxes match their bars: grey before the first sum, yellow while added, green once they add up.
  const pointerState = when === 'met' ? 'dim' : when === 'before' ? 'idle' : found ? 'done' : 'active';
  return {
    label: 'Sum of the two values',
    cells: [
      { value: left, state: pointerState, sub: 'a[left]' },
      { value: right, state: pointerState, sub: 'a[right]' },
      when === 'adding'
        ? { value: sum, state: found ? 'done' : 'idle', sub: 'sum' }
        : { value: when === 'met' ? 'no pair' : '?', state: 'dim', sub: 'sum' },
      { value: target, state: 'dim', sub: 'target' },
    ],
  };
}

/** Twelve sorted values. With the opening target of 81, both pointers move several times before the pair turns up. */
const PAIR_VALUES = '4, 9, 13, 18, 22, 27, 31, 36, 40, 45, 52, 58';

export const twoPointers: Algorithm = {
  id: 'two-pointers',
  name: 'Two pointers',
  aka: 'two-sum on a sorted array',
  group: 'Arrays',
  sorts: false,
  summary:
    'Find two values in a sorted array that add up to a target. A pointer starts at each end and they walk inwards, so each value is looked at once instead of trying every pair.',
  complexity: { best: 'O(1)', average: 'O(n)', worst: 'O(n)', space: 'O(1)', n: 'the number of values, already sorted (sorting them first takes O(n log n))' },
  howItWorks: [
    'The array must be sorted. Put a pointer called left on the smallest value and one called right on the largest.',
    'Add the two values they point at and compare the sum with the target.',
    'If the sum is too small, the only way to make it bigger is to move left one step right, onto a larger value.',
    'If the sum is too big, move right one step left, onto a smaller value.',
    'Each move rules out one value for good: it cannot be part of any pair that is still possible. That is why nothing is missed.',
    'The pointers meet after at most n − 1 moves. Trying every pair would take about n × n / 2 sums.',
  ],
  pseudocode: [
    'left ← 0,  right ← n − 1',
    'while left < right:',
    '  sum ← a[left] + a[right]',
    '  if sum = target: return (left, right)',
    '  if sum < target: left ← left + 1',
    '  else: right ← right − 1',
    'return no pair',
  ],
  sources: {
    python: `
def pair_with_sum(a, target):
    left, right = 0, len(a) - 1  @@0
    while left < right:  @@1
        total = a[left] + a[right]  @@2
        if total == target:  @@3
            return (left, right)  @@3
        if total < target:  @@4
            left += 1  # need a bigger sum  @@4
        else:  @@5
            right -= 1  # need a smaller sum  @@5
    return None  @@6`,
    java: `
static int[] pairWithSum(int[] a, int target) {
    int left = 0, right = a.length - 1;  @@0
    while (left < right) {  @@1
        int sum = a[left] + a[right];  @@2
        if (sum == target) return new int[] { left, right };  @@3
        if (sum < target) left++;  // need a bigger sum  @@4
        else right--;  // need a smaller sum  @@5
    }
    return null;  @@6
}`,
    cpp: `
// Returns the two positions, or {-1, -1} when no pair adds up to target.
pair<int, int> pairWithSum(const vector<int>& a, int target) {
    int left = 0, right = (int)a.size() - 1;  @@0
    while (left < right) {  @@1
        int sum = a[left] + a[right];  @@2
        if (sum == target) return {left, right};  @@3
        if (sum < target) left++;  // need a bigger sum  @@4
        else right--;  // need a smaller sum  @@5
    }
    return {-1, -1};  @@6
}`,
    c: `
// Stores the two positions and returns 1, or returns 0 when no pair adds up to target.
int pair_with_sum(const int a[], int n, int target, int *first, int *second) {
    int left = 0, right = n - 1;  @@0
    while (left < right) {  @@1
        int sum = a[left] + a[right];  @@2
        if (sum == target) {  @@3
            *first = left;  @@3
            *second = right;  @@3
            return 1;  @@3
        }
        if (sum < target) left++;  // need a bigger sum  @@4
        else right--;  // need a smaller sum  @@5
    }
    return 0;  @@6
}`,
  },
  defaultValues: PAIR_VALUES,
  defaultTarget: '81',
  presets: [
    { label: 'Pair in the middle', values: PAIR_VALUES, target: '81' },
    { label: 'Pair at the two ends', values: PAIR_VALUES, target: '62' },
    { label: 'No pair adds up', values: PAIR_VALUES, target: '30' },
    { label: 'Two equal values', values: '5, 5, 12, 20, 31', target: '10' },
  ],
  needsTarget: true,
  targetLabel: 'Target sum',
  checkTarget: (_target, values) => (values.length < 2 ? 'A pair needs at least two values. Add more values.' : undefined),
  doneLabel: 'Pair found',
  needsSorted: true,
  run(values, target = 0) {
    const r = createRecorder(values);
    const { a } = r;
    const n = a.length;
    if (n < 2) {
      r.snap({ line: 6, note: 'A pair needs at least two values. Add more values above.' });
      return r.steps;
    }

    let left = 0;
    let right = n - 1;
    r.snap({
      range: [left, right],
      pointers: { left, right },
      line: 0,
      aux: [sumRow(a[left], a[right], target, 'before')],
      note: `Put left on the smallest value, ${a[left]}, and right on the largest, ${a[right]}.`,
    });

    while (left < right) {
      const sum = a[left] + a[right];
      const shared = { compare: [left, right], range: [left, right] as [number, number], pointers: { left, right }, aux: [sumRow(a[left], a[right], target)] };
      r.countComparison();
      if (sum === target) {
        r.sorted.add(left);
        r.sorted.add(right);
        r.snap({
          ...shared,
          compare: [],
          line: 3,
          note: `${a[left]} + ${a[right]} = ${sum}, the target. The pair is at positions ${left} and ${right}.`,
        });
        return r.steps;
      }
      if (sum < target) {
        r.snap({
          ...shared,
          line: 4,
          note: `${a[left]} + ${a[right]} = ${sum}, smaller than ${target}. ${a[right]} is the largest partner ${a[left]} could have, so ${a[left]} cannot be in the pair. Move left one step right.`,
        });
        left++;
      } else {
        r.snap({
          ...shared,
          line: 5,
          note: `${a[left]} + ${a[right]} = ${sum}, larger than ${target}. ${a[left]} is the smallest partner ${a[right]} could have, so ${a[right]} cannot be in the pair. Move right one step left.`,
        });
        right--;
      }
    }
    r.snap({
      range: [left, right],
      pointers: { left, right },
      line: 6,
      aux: [sumRow(a[left], a[right], target, 'met')],
      note: `The pointers have met at position ${left}, so no two values add up to ${target}.`,
    });
    return r.steps;
  },
};

/* ---------- Sliding window ---------- */

/** Twelve values whose best window of four sits in the middle. */
const WINDOW_VALUES = '14, 38, 9, 52, 71, 88, 63, 27, 45, 19, 33, 8';

/** Says what is wrong with a window size for an array of n values, or nothing when it fits. */
export function windowSizeProblem(k: number, n: number): string | undefined {
  if (Number.isInteger(k) && k >= 1 && k <= n) return undefined;
  return `The window size must be a whole number from 1 to ${n}, the number of values. Change it above.`;
}

/** The boxes under the bars: what went out, what came in, the sum now and the best so far. */
function windowRow(sum: number, best: number | undefined, change?: { out: number; in: number }, done = false): AuxRow {
  return {
    label: 'Window sum',
    cells: [
      ...(change
        ? [
            { value: `− ${change.out}`, state: 'dim' as const, sub: 'goes out' },
            { value: `+ ${change.in}`, state: 'active' as const, sub: 'comes in' },
          ]
        : []),
      { value: sum, state: done ? ('dim' as const) : ('idle' as const), sub: 'sum' },
      ...(best === undefined ? [] : [{ value: best, state: 'done' as const, sub: 'best' }]),
    ],
  };
}

export const slidingWindow: Algorithm = {
  id: 'sliding-window',
  name: 'Sliding window',
  aka: 'fixed-size window',
  group: 'Arrays',
  sorts: false,
  summary:
    'Find the largest sum of any k neighbours. Add up the first k once, then slide the window along: add the value that comes in and subtract the one that goes out.',
  complexity: { best: 'O(n)', average: 'O(n)', worst: 'O(n)', space: 'O(1)', n: 'the number of values; k, the window size, does not change it' },
  howItWorks: [
    'A window is a run of k neighbouring values. The question is which window has the largest sum.',
    'Add up the first k values. That is the sum of the first window, and the best so far.',
    'Slide the window one position right. One value comes in on the right and one goes out on the left; the k − 1 values in between stay.',
    'So the new sum is the old sum, plus the value that came in, minus the value that went out. Nothing else needs adding again.',
    'After every slide, keep the sum if it beats the best so far.',
    'Adding up every window from scratch would take about n × k additions. Sliding takes about 2 × n, whatever k is.',
  ],
  pseudocode: [
    'sum ← a[0] + a[1] + ... + a[k − 1]',
    'best ← sum',
    'for i from k to n − 1:',
    '  sum ← sum + a[i] − a[i − k]',
    '  if sum > best: best ← sum',
    'return best',
  ],
  sources: {
    python: `
def max_window_sum(a, k):
    total = 0
    for i in range(k):  @@0
        total += a[i]  @@0
    best = total  @@1
    for i in range(k, len(a)):  @@2
        total += a[i] - a[i - k]  # one comes in, one goes out  @@3
        if total > best:  @@4
            best = total  @@4
    return best  @@5`,
    java: `
static int maxWindowSum(int[] a, int k) {
    int sum = 0;
    for (int i = 0; i < k; i++) {  @@0
        sum += a[i];  @@0
    }
    int best = sum;  @@1
    for (int i = k; i < a.length; i++) {  @@2
        sum += a[i] - a[i - k];  // one comes in, one goes out  @@3
        if (sum > best) best = sum;  @@4
    }
    return best;  @@5
}`,
    cpp: `
int maxWindowSum(const vector<int>& a, int k) {
    int sum = 0;
    for (int i = 0; i < k; i++) {  @@0
        sum += a[i];  @@0
    }
    int best = sum;  @@1
    for (int i = k; i < (int)a.size(); i++) {  @@2
        sum += a[i] - a[i - k];  // one comes in, one goes out  @@3
        if (sum > best) best = sum;  @@4
    }
    return best;  @@5
}`,
    c: `
int max_window_sum(const int a[], int n, int k) {
    int sum = 0;
    for (int i = 0; i < k; i++) {  @@0
        sum += a[i];  @@0
    }
    int best = sum;  @@1
    for (int i = k; i < n; i++) {  @@2
        sum += a[i] - a[i - k];  // one comes in, one goes out  @@3
        if (sum > best) best = sum;  @@4
    }
    return best;  @@5
}`,
  },
  defaultValues: WINDOW_VALUES,
  defaultTarget: '4',
  presets: [
    { label: 'Best window in the middle', values: WINDOW_VALUES, target: '4' },
    { label: 'Best window at the end', values: '9, 4, 12, 7, 15, 22, 31, 40, 48, 57', target: '3' },
    { label: 'A tie keeps the first', values: '20, 10, 20, 10, 20, 10, 20', target: '2' },
    { label: 'Window of 1', values: WINDOW_VALUES, target: '1' },
    { label: 'Window as wide as the array', values: '12, 30, 7, 25, 18, 9', target: '6' },
  ],
  needsTarget: true,
  targetLabel: 'Window size',
  checkTarget: (k, values) => windowSizeProblem(k, values.length),
  doneLabel: 'Best window',
  run(values, k = 1) {
    const r = createRecorder(values);
    const { a } = r;
    const n = a.length;
    // The page checks the size first (checkTarget) and shows the problem as an error.
    // Called directly with a size that does not fit, the run explains it in a single step;
    // -1 means no line of code is highlighted.
    const problem = windowSizeProblem(k, n);
    if (problem) {
      r.snap({ line: -1, note: problem });
      return r.steps;
    }

    // The first window: add its values up one at a time.
    let sum = 0;
    for (let i = 0; i < k; i++) {
      sum += a[i];
      r.snap({
        compare: [i],
        range: [0, k - 1],
        pointers: { i },
        line: 0,
        aux: [windowRow(sum, undefined)],
        note:
          i === 0
            ? `The first window covers positions 0 to ${k - 1}. Start its sum with ${a[0]}.`
            : `Add ${a[i]} to the sum: ${sum - a[i]} + ${a[i]} = ${sum}.`,
      });
    }
    let best = sum;
    let bestStart = 0;
    r.snap({
      range: [0, k - 1],
      line: 1,
      aux: [windowRow(sum, best)],
      note: `The first window adds up to ${sum}. It is the only window seen so far, so it is the best.`,
    });

    // Slide: one value comes in on the right, one goes out on the left.
    for (let i = k; i < n; i++) {
      const out = i - k;
      const before = sum;
      sum += a[i] - a[out];
      const range: [number, number] = [out + 1, i];
      const pointers = { out, in: i };
      r.snap({
        compare: [i],
        range,
        pointers,
        line: 3,
        aux: [windowRow(sum, best, { out: a[out], in: a[i] })],
        note: `Slide one position right. ${a[i]} comes in and ${a[out]} goes out: ${before} + ${a[i]} − ${a[out]} = ${sum}.`,
      });

      r.countComparison();
      if (sum > best) {
        const old = best;
        best = sum;
        bestStart = out + 1;
        r.snap({
          range,
          pointers,
          line: 4,
          aux: [windowRow(sum, best)],
          note: `${sum} beats the best so far, ${old}. Remember this window, positions ${bestStart} to ${i}.`,
        });
      } else {
        r.snap({
          range,
          pointers,
          line: 4,
          aux: [windowRow(sum, best)],
          note: `${sum} does not beat the best so far, ${best}. Keep the old best.`,
        });
      }
    }

    for (let i = bestStart; i < bestStart + k; i++) r.sorted.add(i);
    r.snap({
      range: [bestStart, bestStart + k - 1],
      line: 5,
      aux: [windowRow(sum, best, undefined, true)],
      note: `Every window has been seen. The largest sum of ${k} neighbour${k === 1 ? '' : 's'} is ${best}, at positions ${bestStart} to ${bestStart + k - 1}.`,
    });
    return r.steps;
  },
};

export const arrayTechniques: Algorithm[] = [twoPointers, slidingWindow];
