// Shared types for the array algorithms (sorting and searching).
//
// Like the ciphers, an algorithm's `run` function returns the list of steps
// it took. Each step is a snapshot of the array plus what to highlight.

/** One box in an extra row under the bars: a count, a bucket entry, an output slot ... */
export interface AuxCell {
  value: string | number;
  /** How the box is coloured: being read or written (active), finished (done), or not in use (dim). */
  state?: 'idle' | 'active' | 'done' | 'dim';
  /** Small text under the box, for example its index. */
  sub?: string;
}

/** An extra row of boxes under the bars, for example the counts of a counting sort. */
export interface AuxRow {
  label: string;
  cells: AuxCell[];
}

export interface ArrayStep {
  /** The array at this moment. */
  array: number[];
  /** A stable id for each element, so the bars can slide when elements move. */
  ids: number[];
  /** Positions being compared in this step. */
  compare: number[];
  /** Positions that were just swapped or moved. */
  moved: number[];
  /** Positions known to hold their final value. */
  sorted: number[];
  /** The part of the array the algorithm is working on. Positions outside it are dimmed. */
  range?: [number, number];
  pivot?: number;
  /** For searches: the position where the target was found. */
  found?: number;
  /** The recursive calls that are waiting, outermost first. Empty for algorithms that do not recurse. */
  stack: string[];
  /** Named markers shown under the bars, for example { low: 0, mid: 3, high: 7 }. */
  pointers: Record<string, number>;
  /** Plain-language description of the step. */
  note: string;
  /** Which line of the pseudocode this step belongs to. */
  line: number;
  /** Running totals up to and including this step. */
  comparisons: number;
  moves: number;
  /** Extra rows of boxes drawn under the bars (counts, buckets, an output array ...). */
  aux?: AuxRow[];
}

import type { Sources } from './code';

export interface Complexity {
  best: string;
  average: string;
  worst: string;
  space: string;
  /** What n stands for in the running times above, shown beside them. */
  n?: string;
}

export interface Algorithm {
  id: string;
  name: string;
  aka?: string;
  /** The sidebar heading: 'Sorting', 'Searching', 'Arrays' ... */
  group: string;
  /** Whether it rearranges the array. Decides the colour key and the counters. Defaults to group === 'Sorting'. */
  sorts?: boolean;
  summary: string;
  complexity: Complexity;
  /** Whether equal values keep their original order. Only meaningful for sorts. */
  stable?: boolean;
  howItWorks: string[];
  pseudocode: string[];
  /** The real code. The original algorithms keep theirs in code.ts instead. */
  sources?: Sources;
  /** The values in the box when the page opens. */
  defaultValues?: string;
  /** Searches look for a target value. */
  needsTarget?: boolean;
  /** What the second number is called when it is not a search target, for example "Window size". */
  targetLabel?: string;
  defaultTarget?: string;
  /** Says what is wrong with the second number for these values, or nothing when it is fine. */
  checkTarget?(target: number, values: number[]): string | undefined;
  /** Examples of its own, shown before the general ones. Each can also set the second number. */
  presets?: { label: string; values: string; target?: string }[];
  /** What green means in the colour key, when it is not "In final place" or "Found". */
  doneLabel?: string;
  /** Binary search only works on sorted input, so the page sorts the values first. */
  needsSorted?: boolean;
  /** Recursive sorts also show their call stack. */
  showCallStack?: boolean;
  /** Binary search also draws the tree of middle positions it can visit. */
  showSearchTree?: boolean;
  /** Heap sort also draws the array as the binary tree it stands for. */
  showHeapTree?: boolean;
  run(values: number[], target?: number): ArrayStep[];
}

type Snapshot = Partial<Pick<ArrayStep, 'compare' | 'moved' | 'range' | 'pivot' | 'found' | 'pointers' | 'aux'>> &
  Pick<ArrayStep, 'note' | 'line'>;

/**
 * Keeps the working array and records a step whenever `snap` is called.
 * The algorithms change the array only through `swap` and `moveTo`, so the
 * ids and the move counter stay in step with the values.
 */
export function createRecorder(values: number[]) {
  const a = [...values];
  const ids = values.map((_, index) => index);
  const sorted = new Set<number>();
  const steps: ArrayStep[] = [];
  const stack: string[] = [];
  let comparisons = 0;
  let moves = 0;

  return {
    /** The working array. Read from it freely; change it with swap or moveTo. */
    a,
    sorted,
    steps,
    /** A recursive call starts: put it on the call stack. */
    enter(call: string) {
      stack.push(call);
    },
    /** The call on top of the stack returns. */
    leave() {
      stack.pop();
    },
    countComparison() {
      comparisons++;
    },
    /** Writes a value straight into a position (counting, radix and merge-style sorts). Counts as a move. */
    write(position: number, value: number) {
      a[position] = value;
      moves++;
    },
    swap(i: number, j: number) {
      [a[i], a[j]] = [a[j], a[i]];
      [ids[i], ids[j]] = [ids[j], ids[i]];
      moves++;
    },
    /** Takes the element at `from` out and puts it back at `to`, sliding the ones in between along. */
    moveTo(from: number, to: number) {
      a.splice(to, 0, a.splice(from, 1)[0]);
      ids.splice(to, 0, ids.splice(from, 1)[0]);
      moves++;
    },
    snap(step: Snapshot) {
      steps.push({
        array: [...a],
        ids: [...ids],
        compare: step.compare ?? [],
        moved: step.moved ?? [],
        sorted: [...sorted],
        range: step.range,
        pivot: step.pivot,
        found: step.found,
        stack: [...stack],
        pointers: step.pointers ?? {},
        note: step.note,
        line: step.line,
        comparisons,
        moves,
        aux: step.aux,
      });
    },
    /** Marks every position as final and records the closing step. */
    finish(note: string, line: number) {
      for (let i = 0; i < a.length; i++) sorted.add(i);
      this.snap({ note, line });
    },
  };
}

export type Recorder = ReturnType<typeof createRecorder>;
