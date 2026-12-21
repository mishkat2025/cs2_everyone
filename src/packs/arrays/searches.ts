// Four ways to search a sorted array that are not plain binary search:
// jump, interpolation, exponential and ternary search. Each one records
// every value it looks at, in the same shape the sorting pages use.

import { createRecorder, type Algorithm } from '../../dsa/types';

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? '' : 's'}`;

/** Sixteen sorted values, the most the bars hold. Several searches open on them. */
const SIXTEEN = '3, 8, 14, 19, 25, 31, 36, 42, 47, 53, 58, 64, 71, 77, 85, 92';

/* ---------- Jump search ---------- */

export const jumpSearch: Algorithm = {
  id: 'jump-search',
  name: 'Jump search',
  aka: 'block search',
  group: 'Searching',
  sorts: false,
  summary:
    'On a sorted array, leap ahead a block at a time until a block ends at or past the target, then walk through that one block. It needs about √n looks.',
  complexity: { best: 'O(1)', average: 'O(√n)', worst: 'O(√n)', space: 'O(1)', n: 'the number of values, already sorted' },
  howItWorks: [
    'The array must be sorted. Cut it into blocks of about √n values: 16 values make four blocks of 4.',
    'Look only at the last value of each block. If it is smaller than the target, the whole block is too small, so jump over it.',
    'The first block whose last value is not smaller than the target is the only one that can hold it.',
    'Walk through that block one value at a time until the target turns up or a larger value shows it is missing.',
    'With blocks of √n there are at most √n jumps and then at most √n single steps. A million values need about 2,000 looks.',
    'Binary search needs fewer looks, but jump search never goes backwards by more than one block, which suits data that is slow to rewind.',
  ],
  pseudocode: [
    'step ← √n rounded down,  start ← 0',
    'while the block [start, start + step) ends in a value < target:',
    '  start ← start + step',
    'i ← start;  while i is in the block and a[i] < target: i ← i + 1',
    'if a[i] = target: return i',
    'return not found',
  ],
  sources: {
    python: `
def jump_search(a, target):
    n = len(a)
    step = max(1, int(n ** 0.5))  @@0
    start = 0  @@0
    # Jump while the last value of the block is too small.
    while start < n and a[min(start + step, n) - 1] < target:  @@1
        start += step  @@2
    # Walk through the one block that can hold the target.
    i = start  @@3
    while i < min(start + step, n) and a[i] < target:  @@3
        i += 1  @@3
    if i < n and a[i] == target:  @@4
        return i  @@4
    return -1  @@5`,
    java: `
static int jumpSearch(int[] a, int target) {
    int n = a.length;
    int step = Math.max(1, (int) Math.sqrt(n));  @@0
    int start = 0;  @@0
    // Jump while the last value of the block is too small.
    while (start < n && a[Math.min(start + step, n) - 1] < target) {  @@1
        start += step;  @@2
    }
    // Walk through the one block that can hold the target.
    int i = start;  @@3
    while (i < Math.min(start + step, n) && a[i] < target) {  @@3
        i++;  @@3
    }
    if (i < n && a[i] == target) return i;  @@4
    return -1;  @@5
}`,
    cpp: `
int jumpSearch(const vector<int>& a, int target) {
    int n = a.size();
    int step = max(1, (int)sqrt(n));  @@0
    int start = 0;  @@0
    // Jump while the last value of the block is too small.
    while (start < n && a[min(start + step, n) - 1] < target) {  @@1
        start += step;  @@2
    }
    // Walk through the one block that can hold the target.
    int i = start;  @@3
    while (i < min(start + step, n) && a[i] < target) {  @@3
        i++;  @@3
    }
    if (i < n && a[i] == target) return i;  @@4
    return -1;  @@5
}`,
    c: `
int jump_search(const int a[], int n, int target) {
    int step = (int)sqrt(n);  @@0
    if (step < 1) step = 1;  @@0
    int start = 0;  @@0
    // Jump while the last value of the block is too small.
    while (start < n) {  @@1
        int end = start + step < n ? start + step : n;  @@1
        if (a[end - 1] >= target) break;  @@1
        start += step;  @@2
    }
    // Walk through the one block that can hold the target.
    int end = start + step < n ? start + step : n;  @@3
    int i = start;  @@3
    while (i < end && a[i] < target) i++;  @@3
    if (i < n && a[i] == target) return i;  @@4
    return -1;  @@5
}`,
  },
  defaultValues: SIXTEEN,
  defaultTarget: '85',
  presets: [
    { label: 'Found in the last block', values: SIXTEEN, target: '85' },
    { label: 'Not in the array', values: SIXTEEN, target: '50' },
    { label: 'Larger than every value', values: SIXTEEN, target: '99' },
    { label: '9 values, blocks of 3', values: '2, 7, 11, 18, 24, 30, 37, 45, 51', target: '45' },
  ],
  needsTarget: true,
  needsSorted: true,
  run(values, target = 0) {
    const r = createRecorder(values);
    const { a } = r;
    const n = a.length;
    if (n === 0) {
      r.snap({ line: 5, note: 'The array is empty, so there is nothing to find.' });
      return r.steps;
    }

    const step = Math.max(1, Math.floor(Math.sqrt(n)));
    const root = Number.isInteger(Math.sqrt(n)) ? `${Math.sqrt(n)}` : `about ${Math.sqrt(n).toFixed(2)}`;
    r.snap({
      range: [0, n - 1],
      pointers: { start: 0 },
      line: 0,
      note: `There are ${plural(n, 'value')} and the square root of ${n} is ${root}, so each block holds ${plural(step, 'value')}.`,
    });

    // Jump: look only at the last value of each block.
    let start = 0;
    while (start < n) {
      const end = Math.min(start + step, n) - 1;
      r.countComparison();
      if (a[end] >= target) {
        r.snap({
          compare: [end],
          range: [start, n - 1],
          pointers: { start, end },
          line: 1,
          note: `The block from position ${start} to ${end} ends in ${a[end]}, which is not smaller than ${target}. If ${target} is in the array, it is in this block. Stop jumping.`,
        });
        break;
      }
      r.snap({
        compare: [end],
        range: [start, n - 1],
        pointers: { start, end },
        line: 2,
        note: `The block from position ${start} to ${end} ends in ${a[end]}, which is smaller than ${target}. The whole block is too small, so jump over it.`,
      });
      start += step;
    }
    if (start >= n) {
      r.snap({ line: 5, note: `Every block ended in a value smaller than ${target}, so ${target} is not in the array.` });
      return r.steps;
    }

    // Walk: the last value of this block is not smaller than the target, so the walk always stops inside it.
    const end = Math.min(start + step, n) - 1;
    let i = start;
    while (a[i] < target) {
      r.countComparison();
      r.snap({
        compare: [i],
        range: [start, end],
        pointers: { i },
        line: 3,
        note: `${a[i]} is smaller than ${target}. Move one position right.`,
      });
      i++;
    }
    r.countComparison();
    if (a[i] === target) {
      r.snap({ compare: [i], found: i, range: [start, end], pointers: { i }, line: 4, note: `${a[i]} is the target. Found at position ${i}.` });
    } else {
      r.snap({
        compare: [i],
        range: [start, end],
        pointers: { i },
        line: 5,
        note: `${a[i]} is larger than ${target}. The values only grow from here, so ${target} is not in the array.`,
      });
    }
    return r.steps;
  },
};

/* ---------- Interpolation search ---------- */

/** The gaps between neighbours grow by one each time, so the guesses are close but not exact. */
const GROWING_GAPS = '2, 3, 5, 8, 12, 17, 23, 30, 38, 47, 57, 68, 80, 93';

export const interpolationSearch: Algorithm = {
  id: 'interpolation-search',
  name: 'Interpolation search',
  group: 'Searching',
  sorts: false,
  summary:
    'Guess where the target should be from its value, the way you open a dictionary near the back for a word starting with T. On evenly spread data it needs very few looks.',
  complexity: { best: 'O(1)', average: 'O(log log n)', worst: 'O(n)', space: 'O(1)', n: 'the number of values, already sorted; the average needs evenly spread values' },
  howItWorks: [
    'The array must be sorted. Keep a range from low to high that could still hold the target.',
    'Binary search always looks in the middle. Interpolation search asks how far the target is between the two end values, and looks the same fraction of the way along the range.',
    'If the range runs from 10 to 90 and the target is 70, it is three quarters of the way up, so the guess lands three quarters of the way along.',
    'Compare the value at the guess with the target, then keep only the side that can still hold it, as binary search does.',
    'If both ends hold the same value the formula would divide by zero, so the search simply looks at low.',
    'When the values are spread evenly the guess is nearly right every time. When they are bunched up, for example 1, 2, 3, 4, 99, the guesses creep along one position at a time.',
  ],
  pseudocode: [
    'low ← 0,  high ← n − 1',
    'while low ≤ high and a[low] ≤ target ≤ a[high]:',
    '  if a[low] = a[high]: pos ← low',
    '  else: pos ← low + (target − a[low]) × (high − low) / (a[high] − a[low]), rounded down',
    '  if a[pos] = target: return pos',
    '  if a[pos] < target: low ← pos + 1',
    '  else: high ← pos − 1',
    'return not found',
  ],
  sources: {
    python: `
def interpolation_search(a, target):
    low, high = 0, len(a) - 1  @@0
    while low <= high and a[low] <= target <= a[high]:  @@1
        if a[low] == a[high]:  @@2
            pos = low  # every value in the range is the same  @@2
        else:  @@3
            pos = low + (target - a[low]) * (high - low) // (a[high] - a[low])  @@3
        if a[pos] == target:  @@4
            return pos  @@4
        if a[pos] < target:  @@5
            low = pos + 1  @@5
        else:  @@6
            high = pos - 1  @@6
    return -1  @@7`,
    java: `
static int interpolationSearch(int[] a, int target) {
    int low = 0, high = a.length - 1;  @@0
    while (low <= high && a[low] <= target && target <= a[high]) {  @@1
        int pos;
        if (a[low] == a[high]) {  @@2
            pos = low;  // every value in the range is the same  @@2
        } else {  @@3
            pos = low + (target - a[low]) * (high - low) / (a[high] - a[low]);  @@3
        }
        if (a[pos] == target) return pos;  @@4
        if (a[pos] < target) low = pos + 1;  @@5
        else high = pos - 1;  @@6
    }
    return -1;  @@7
}`,
    cpp: `
int interpolationSearch(const vector<int>& a, int target) {
    int low = 0, high = (int)a.size() - 1;  @@0
    while (low <= high && a[low] <= target && target <= a[high]) {  @@1
        int pos;
        if (a[low] == a[high]) {  @@2
            pos = low;  // every value in the range is the same  @@2
        } else {  @@3
            pos = low + (target - a[low]) * (high - low) / (a[high] - a[low]);  @@3
        }
        if (a[pos] == target) return pos;  @@4
        if (a[pos] < target) low = pos + 1;  @@5
        else high = pos - 1;  @@6
    }
    return -1;  @@7
}`,
    c: `
int interpolation_search(const int a[], int n, int target) {
    int low = 0, high = n - 1;  @@0
    while (low <= high && a[low] <= target && target <= a[high]) {  @@1
        int pos;
        if (a[low] == a[high]) {  @@2
            pos = low;  // every value in the range is the same  @@2
        } else {  @@3
            pos = low + (target - a[low]) * (high - low) / (a[high] - a[low]);  @@3
        }
        if (a[pos] == target) return pos;  @@4
        if (a[pos] < target) low = pos + 1;  @@5
        else high = pos - 1;  @@6
    }
    return -1;  @@7
}`,
  },
  defaultValues: GROWING_GAPS,
  defaultTarget: '47',
  presets: [
    { label: 'Gaps that grow', values: GROWING_GAPS, target: '47' },
    { label: 'Evenly spread', values: '10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80, 85', target: '60' },
    { label: 'Bunched up', values: '1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 99', target: '15' },
    { label: 'All the same', values: '40, 40, 40, 40, 40, 40', target: '40' },
    { label: 'Not in the array', values: GROWING_GAPS, target: '50' },
  ],
  needsTarget: true,
  needsSorted: true,
  run(values, target = 0) {
    const r = createRecorder(values);
    const { a } = r;
    let low = 0;
    let high = a.length - 1;
    if (a.length === 0) {
      r.snap({ line: 7, note: 'The array is empty, so there is nothing to find.' });
      return r.steps;
    }
    r.snap({
      range: [low, high],
      pointers: { low, high },
      line: 0,
      note: `Start with the whole array: low is position ${low} and high is position ${high}.`,
    });

    while (low <= high && a[low] <= target && target <= a[high]) {
      // Work out the guess. Equal ends would mean dividing by zero, so they are handled first.
      let pos: number;
      if (a[low] === a[high]) {
        pos = low;
        r.snap({
          compare: [low, high],
          range: [low, high],
          pointers: { low, high },
          line: 2,
          note: `Both ends of the range hold ${a[low]}, so the formula would divide by zero. Look at low, position ${low}, instead.`,
        });
      } else {
        const top = (target - a[low]) * (high - low);
        const bottom = a[high] - a[low];
        pos = low + Math.floor(top / bottom);
        const exact = low + top / bottom;
        const rounded = Number.isInteger(exact) ? `${pos}` : `${exact.toFixed(2)}, rounded down to ${pos}`;
        r.snap({
          compare: [low, high],
          range: [low, high],
          pointers: { low, high },
          line: 3,
          note: `Guess: pos = ${low} + (${target} − ${a[low]}) × (${high} − ${low}) / (${a[high]} − ${a[low]}) = ${low} + ${top} / ${bottom} = ${rounded}.`,
        });
      }

      const pointers = { low, pos, high };
      r.countComparison();
      if (a[pos] === target) {
        r.snap({ compare: [pos], found: pos, range: [low, high], pointers, line: 4, note: `Position ${pos} holds ${a[pos]}, the target. Found.` });
        return r.steps;
      }
      if (a[pos] < target) {
        r.snap({
          compare: [pos],
          range: [low, high],
          pointers,
          line: 5,
          note: `Position ${pos} holds ${a[pos]}, smaller than ${target}. The target can only be to the right, so low moves to ${pos + 1}.`,
        });
        low = pos + 1;
      } else {
        r.snap({
          compare: [pos],
          range: [low, high],
          pointers,
          line: 6,
          note: `Position ${pos} holds ${a[pos]}, larger than ${target}. The target can only be to the left, so high moves to ${pos - 1}.`,
        });
        high = pos - 1;
      }
    }

    // The loop ended without a match. Say which of its three conditions failed.
    let why: string;
    if (low > high) why = 'The range is empty';
    else if (target < a[low]) why = `${target} is smaller than ${a[low]}, the smallest value left`;
    else why = `${target} is larger than ${a[high]}, the largest value left`;
    r.snap({
      range: [low, high],
      pointers: low <= high ? { low, high } : {},
      line: 7,
      note: `${why}, so ${target} is not in the array.`,
    });
    return r.steps;
  },
};

/* ---------- Exponential search ---------- */

export const exponentialSearch: Algorithm = {
  id: 'exponential-search',
  name: 'Exponential search',
  aka: 'doubling search, galloping search',
  group: 'Searching',
  sorts: false,
  summary:
    'Look at positions 1, 2, 4, 8 and so on until one reaches the target, then binary search between the last two. It is quick when the target sits near the front.',
  complexity: { best: 'O(1)', average: 'O(log i)', worst: 'O(log n)', space: 'O(1)', n: 'the number of values, already sorted; i is the position of the target' },
  howItWorks: [
    'The array must be sorted. First check position 0.',
    'Then look at position 1, then 2, 4, 8 and so on, doubling the bound each time, while the value there is smaller than the target.',
    'The doubling stops when the bound holds a value that is not smaller than the target, or when it runs off the end of the array.',
    'The target, if it exists, now sits between half the bound and the bound. Run an ordinary binary search on that stretch only.',
    'If the target is at position i, the doubling takes about log i looks and so does the binary search. That is the "i" in O(log i): a target near the front is found quickly, however long the array is.',
    'Because it never needs the length up front, it also suits lists that are endless or still growing.',
  ],
  pseudocode: [
    'if a[0] = target: return 0',
    'bound ← 1',
    'while bound < n and a[bound] < target:',
    '  bound ← bound × 2',
    'low ← bound / 2,  high ← min(bound, n − 1)',
    'while low ≤ high:',
    '  mid ← (low + high) / 2, rounded down',
    '  if a[mid] = target: return mid',
    '  if a[mid] < target: low ← mid + 1',
    '  else: high ← mid − 1',
    'return not found',
  ],
  sources: {
    python: `
def exponential_search(a, target):
    n = len(a)
    if n == 0:
        return -1
    if a[0] == target:  @@0
        return 0  @@0
    bound = 1  @@1
    while bound < n and a[bound] < target:  @@2
        bound *= 2  @@3
    low, high = bound // 2, min(bound, n - 1)  @@4
    while low <= high:  @@5
        mid = (low + high) // 2  @@6
        if a[mid] == target:  @@7
            return mid  @@7
        if a[mid] < target:  @@8
            low = mid + 1  @@8
        else:  @@9
            high = mid - 1  @@9
    return -1  @@10`,
    java: `
static int exponentialSearch(int[] a, int target) {
    int n = a.length;
    if (n == 0) return -1;
    if (a[0] == target) return 0;  @@0
    int bound = 1;  @@1
    while (bound < n && a[bound] < target) {  @@2
        bound *= 2;  @@3
    }
    int low = bound / 2, high = Math.min(bound, n - 1);  @@4
    while (low <= high) {  @@5
        int mid = (low + high) / 2;  @@6
        if (a[mid] == target) return mid;  @@7
        if (a[mid] < target) low = mid + 1;  @@8
        else high = mid - 1;  @@9
    }
    return -1;  @@10
}`,
    cpp: `
int exponentialSearch(const vector<int>& a, int target) {
    int n = a.size();
    if (n == 0) return -1;
    if (a[0] == target) return 0;  @@0
    int bound = 1;  @@1
    while (bound < n && a[bound] < target) {  @@2
        bound *= 2;  @@3
    }
    int low = bound / 2, high = min(bound, n - 1);  @@4
    while (low <= high) {  @@5
        int mid = (low + high) / 2;  @@6
        if (a[mid] == target) return mid;  @@7
        if (a[mid] < target) low = mid + 1;  @@8
        else high = mid - 1;  @@9
    }
    return -1;  @@10
}`,
    c: `
int exponential_search(const int a[], int n, int target) {
    if (n == 0) return -1;
    if (a[0] == target) return 0;  @@0
    int bound = 1;  @@1
    while (bound < n && a[bound] < target) {  @@2
        bound *= 2;  @@3
    }
    int low = bound / 2;  @@4
    int high = bound < n - 1 ? bound : n - 1;  @@4
    while (low <= high) {  @@5
        int mid = (low + high) / 2;  @@6
        if (a[mid] == target) return mid;  @@7
        if (a[mid] < target) low = mid + 1;  @@8
        else high = mid - 1;  @@9
    }
    return -1;  @@10
}`,
  },
  defaultValues: SIXTEEN,
  defaultTarget: '85',
  presets: [
    { label: 'Near the end', values: SIXTEEN, target: '85' },
    { label: 'Near the front', values: SIXTEEN, target: '14' },
    { label: 'Not in the array', values: SIXTEEN, target: '20' },
    { label: 'The first value', values: SIXTEEN, target: '3' },
  ],
  needsTarget: true,
  needsSorted: true,
  run(values, target = 0) {
    const r = createRecorder(values);
    const { a } = r;
    const n = a.length;
    if (n === 0) {
      r.snap({ line: 10, note: 'The array is empty, so there is nothing to find.' });
      return r.steps;
    }

    r.countComparison();
    if (a[0] === target) {
      r.snap({ compare: [0], found: 0, line: 0, note: `Position 0 holds ${a[0]}, the target. Found straight away.` });
      return r.steps;
    }
    r.snap({ compare: [0], line: 0, note: `Position 0 holds ${a[0]}, which is not ${target}.` });

    let bound = 1;
    r.snap({
      pointers: bound < n ? { bound } : {},
      line: 1,
      note: 'Set the bound to position 1. It doubles until the value there is not smaller than the target, or until it runs off the end.',
    });

    // Double the bound while the value there is still too small.
    while (bound < n && a[bound] < target) {
      r.countComparison();
      const next = bound * 2;
      r.snap({
        compare: [bound],
        pointers: { bound },
        line: 3,
        note: `Position ${bound} holds ${a[bound]}, smaller than ${target}. Double the bound to ${next}.`,
      });
      bound = next;
    }
    if (bound < n) {
      r.countComparison();
      r.snap({
        compare: [bound],
        pointers: { bound },
        line: 2,
        note: `Position ${bound} holds ${a[bound]}, which is not smaller than ${target}. The target cannot be past here, so stop doubling.`,
      });
    } else {
      r.snap({ line: 2, note: `The bound ${bound} is past the last position, ${n - 1}. Stop doubling.` });
    }

    let low = Math.floor(bound / 2);
    let high = Math.min(bound, n - 1);
    r.snap({
      range: [low, high],
      pointers: { low, high },
      line: 4,
      note: `The target can only be between positions ${low} and ${high}. Binary search those ${plural(high - low + 1, 'value')} instead of all ${n}.`,
    });

    while (low <= high) {
      const mid = Math.floor((low + high) / 2);
      const pointers = { low, mid, high };
      r.countComparison();
      if (a[mid] === target) {
        r.snap({ compare: [mid], found: mid, range: [low, high], pointers, line: 7, note: `The middle value ${a[mid]} is the target. Found at position ${mid}.` });
        return r.steps;
      }
      if (a[mid] < target) {
        r.snap({ compare: [mid], range: [low, high], pointers, line: 8, note: `The middle value ${a[mid]} is smaller than ${target}, so the target can only be to the right.` });
        low = mid + 1;
      } else {
        r.snap({ compare: [mid], range: [low, high], pointers, line: 9, note: `The middle value ${a[mid]} is larger than ${target}, so the target can only be to the left.` });
        high = mid - 1;
      }
    }
    r.snap({ range: [low, high], line: 10, note: `The range is empty, so ${target} is not in the array.` });
    return r.steps;
  },
};

/* ---------- Ternary search ---------- */

export const ternarySearch: Algorithm = {
  id: 'ternary-search',
  name: 'Ternary search',
  group: 'Searching',
  sorts: false,
  summary:
    'Like binary search, but with two middle points that cut the range into three parts. Each round keeps one third and throws two thirds away.',
  complexity: { best: 'O(1)', average: 'O(log n)', worst: 'O(log n)', space: 'O(1)', n: 'the number of values, already sorted' },
  howItWorks: [
    'The array must be sorted. Keep a range from low to high that could still hold the target.',
    'Pick two points, m1 one third of the way along the range and m2 two thirds of the way along.',
    'If either point holds the target, the search is over.',
    'Otherwise the target is left of m1, right of m2, or between the two. Keep that part and drop the other two.',
    'The range shrinks to a third each round, so there are fewer rounds than in binary search. But each round looks at two values, and in total that is about a quarter more looks than binary search makes.',
    'Its real use is elsewhere: the same two-point idea finds the highest point of a curve that rises and then falls, where binary search has nothing to compare against.',
  ],
  pseudocode: [
    'low ← 0,  high ← n − 1',
    'while low ≤ high:',
    '  m1 ← low + (high − low) / 3,  m2 ← high − (high − low) / 3',
    '  if a[m1] = target: return m1',
    '  if a[m2] = target: return m2',
    '  if target < a[m1]: high ← m1 − 1',
    '  else if target > a[m2]: low ← m2 + 1',
    '  else: low ← m1 + 1,  high ← m2 − 1',
    'return not found',
  ],
  sources: {
    python: `
def ternary_search(a, target):
    low, high = 0, len(a) - 1  @@0
    while low <= high:  @@1
        third = (high - low) // 3  @@2
        m1, m2 = low + third, high - third  @@2
        if a[m1] == target:  @@3
            return m1  @@3
        if a[m2] == target:  @@4
            return m2  @@4
        if target < a[m1]:  @@5
            high = m1 - 1  @@5
        elif target > a[m2]:  @@6
            low = m2 + 1  @@6
        else:  @@7
            low, high = m1 + 1, m2 - 1  @@7
    return -1  @@8`,
    java: `
static int ternarySearch(int[] a, int target) {
    int low = 0, high = a.length - 1;  @@0
    while (low <= high) {  @@1
        int third = (high - low) / 3;  @@2
        int m1 = low + third, m2 = high - third;  @@2
        if (a[m1] == target) return m1;  @@3
        if (a[m2] == target) return m2;  @@4
        if (target < a[m1]) {  @@5
            high = m1 - 1;  @@5
        } else if (target > a[m2]) {  @@6
            low = m2 + 1;  @@6
        } else {  @@7
            low = m1 + 1;  @@7
            high = m2 - 1;  @@7
        }
    }
    return -1;  @@8
}`,
    cpp: `
int ternarySearch(const vector<int>& a, int target) {
    int low = 0, high = (int)a.size() - 1;  @@0
    while (low <= high) {  @@1
        int third = (high - low) / 3;  @@2
        int m1 = low + third, m2 = high - third;  @@2
        if (a[m1] == target) return m1;  @@3
        if (a[m2] == target) return m2;  @@4
        if (target < a[m1]) {  @@5
            high = m1 - 1;  @@5
        } else if (target > a[m2]) {  @@6
            low = m2 + 1;  @@6
        } else {  @@7
            low = m1 + 1;  @@7
            high = m2 - 1;  @@7
        }
    }
    return -1;  @@8
}`,
    c: `
int ternary_search(const int a[], int n, int target) {
    int low = 0, high = n - 1;  @@0
    while (low <= high) {  @@1
        int third = (high - low) / 3;  @@2
        int m1 = low + third, m2 = high - third;  @@2
        if (a[m1] == target) return m1;  @@3
        if (a[m2] == target) return m2;  @@4
        if (target < a[m1]) {  @@5
            high = m1 - 1;  @@5
        } else if (target > a[m2]) {  @@6
            low = m2 + 1;  @@6
        } else {  @@7
            low = m1 + 1;  @@7
            high = m2 - 1;  @@7
        }
    }
    return -1;  @@8
}`,
  },
  defaultValues: SIXTEEN,
  defaultTarget: '77',
  presets: [
    { label: 'Right part, then middle', values: SIXTEEN, target: '77' },
    { label: 'Left part', values: SIXTEEN, target: '14' },
    { label: 'Found at once', values: SIXTEEN, target: '31' },
    { label: 'Not in the array', values: SIXTEEN, target: '50' },
  ],
  needsTarget: true,
  needsSorted: true,
  run(values, target = 0) {
    const r = createRecorder(values);
    const { a } = r;
    let low = 0;
    let high = a.length - 1;
    if (a.length === 0) {
      r.snap({ line: 8, note: 'The array is empty, so there is nothing to find.' });
      return r.steps;
    }
    r.snap({
      range: [low, high],
      pointers: { low, high },
      line: 0,
      note: `Start with the whole array: low is position ${low} and high is position ${high}.`,
    });

    while (low <= high) {
      const third = Math.floor((high - low) / 3);
      const m1 = low + third;
      const m2 = high - third;
      const pointers = { low, m1, m2, high };
      const range: [number, number] = [low, high];
      r.snap({
        compare: [m1, m2],
        range,
        pointers,
        line: 2,
        // m1 and m2 only meet when one position is left: for two or more, third is less than high − low.
        note:
          m1 === m2
            ? `Only position ${low} is left, so m1 and m2 both land on it.`
            : `(${high} − ${low}) / 3 = ${third}${(high - low) % 3 === 0 ? '' : ', rounded down'}. So m1 = ${low} + ${third} = ${m1} and m2 = ${high} − ${third} = ${m2}.`,
      });

      r.countComparison();
      if (a[m1] === target) {
        r.snap({ compare: [m1], found: m1, range, pointers, line: 3, note: `m1 holds ${a[m1]}, the target. Found at position ${m1}.` });
        return r.steps;
      }
      // When both points are the same position the second look repeats the first, so it is not counted again.
      if (m2 !== m1) r.countComparison();
      if (a[m2] === target) {
        r.snap({ compare: [m2], found: m2, range, pointers, line: 4, note: `m2 holds ${a[m2]}, the target. Found at position ${m2}.` });
        return r.steps;
      }
      if (target < a[m1]) {
        r.snap({
          compare: [m1],
          range,
          pointers,
          line: 5,
          note: `${target} is smaller than ${a[m1]} at m1, so it can only be in the left part. Drop everything from m1 on.`,
        });
        high = m1 - 1;
      } else if (target > a[m2]) {
        r.snap({
          compare: [m2],
          range,
          pointers,
          line: 6,
          note: `${target} is larger than ${a[m2]} at m2, so it can only be in the right part. Drop everything up to m2.`,
        });
        low = m2 + 1;
      } else {
        r.snap({
          compare: [m1, m2],
          range,
          pointers,
          line: 7,
          note: `${target} is between ${a[m1]} at m1 and ${a[m2]} at m2, so it can only be in the middle part. Drop both ends.`,
        });
        low = m1 + 1;
        high = m2 - 1;
      }
    }
    r.snap({ range: [low, high], line: 8, note: `The range is empty, so ${target} is not in the array.` });
    return r.steps;
  },
};

export const searches: Algorithm[] = [jumpSearch, interpolationSearch, exponentialSearch, ternarySearch];
