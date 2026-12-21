// Shared pieces for the three sorts that never compare two array values
// against each other to find their place: counting, radix and bucket sort.
//
// Their picture is a set of cards. A card sits in a slot of the array, in a
// bucket or in a slot of the output array, and every step moves cards from
// one place to another. `createWorld` keeps those places and records a
// snapshot of them whenever `snap` is called.

import type { Sources } from '../../dsa/code';
import type { Complexity } from '../../dsa/types';

/** How one thing in the picture is coloured: untouched, being looked at, just changed, or final. */
export type Mark = 'idle' | 'look' | 'moved' | 'done';

/** One value on a card. The id never changes, so the picture can follow the card as it moves. */
export interface Card {
  id: number;
  value: number;
  /** A small letter (a, b, c ...) on values that appear more than once, in input order. It shows that equal values keep their order. */
  tag?: string;
}

export interface CardView extends Card {
  mark: Mark;
}

/** The count array of a counting sort. */
export interface CountView {
  title: string;
  cells: { value: number; mark: Mark }[];
  /** The largest number a cell can reach, for the height of the little bars. */
  scale: number;
  /** Set by the page before the first step: the cells are drawn empty. */
  blank?: boolean;
}

export interface BucketView {
  /** What the bucket is called: a digit for radix sort, "Bucket 2" for bucket sort. */
  label: string;
  /** The values the bucket accepts, for example "40 to 59". */
  range?: string;
  /** Front of the bucket first. */
  cards: CardView[];
  mark: Mark;
}

/** The whole picture at one moment. */
export interface DistStep {
  /** What the array holds in the real program at this moment. */
  values: number[];
  /** The array as the picture shows it: a slot is empty while its card is away in a bucket or in the output. */
  array: (CardView | undefined)[];
  /** Named markers under the array, for example { i: 3 }. */
  pointers: Record<string, number>;
  counts?: CountView;
  output?: (CardView | undefined)[];
  /** Named markers under the output array. */
  outputPointers?: Record<string, number>;
  buckets?: BucketView[];
  /** Radix sort: the digit being read (1, 10 or 100) and how many digits the cards are padded to. */
  place?: number;
  digits?: number;
  note: string;
  /** Which line of the pseudocode this step belongs to. */
  line: number;
  /** Running totals up to and including this step. */
  comparisons: number;
  moves: number;
}

export interface DistributionSort {
  id: string;
  name: string;
  aka?: string;
  group: 'Sorting';
  summary: string;
  complexity: Complexity;
  /** What the letters in the running times stand for, for example "k = largest value". Shown beside them. */
  where?: string;
  stable: boolean;
  howItWorks: string[];
  pseudocode: string[];
  sources: Sources;
  /** The values in the box when the page opens. */
  defaultValues: string;
  /** How many values the page accepts, and the largest one. The smallest is always 0. */
  limits: { count: number; max: number };
  /** Ready-made inputs. Each one shows a different side of the sort. */
  presets: { label: string; make: () => number[] }[];
  /** A second number the visitor can change: the number of buckets. */
  option?: { label: string; help: string; initial: number; min: number; max: number };
  /** The colour key of the picture. Class names are written out in full so Tailwind can see them. */
  legend: { className: string; label: string }[];
  /** One more counter beside the usual ones, for example how many passes the input needs. */
  fact(values: number[], option: number): { label: string; value: number };
  run(values: number[], option?: number): DistStep[];
}

interface SnapOptions {
  note: string;
  line: number;
  /** Colours for single cards, by card id. */
  marks?: Record<number, Mark>;
  /** Colours every card that has no entry in `marks`. */
  allCards?: Mark;
  pointers?: Record<string, number>;
  outputPointers?: Record<string, number>;
  /** Colours for count cells, by index. */
  countMarks?: Record<number, Mark>;
  /** Colours for buckets, by index. */
  bucketMarks?: Record<number, Mark>;
  place?: number;
  digits?: number;
}

/** Gives the letters a, b, c ... to values that appear more than once, in the order they appear. */
function tagRepeats(values: number[]): (string | undefined)[] {
  const total = new Map<number, number>();
  for (const value of values) total.set(value, (total.get(value) ?? 0) + 1);
  const seen = new Map<number, number>();
  return values.map((value) => {
    if (total.get(value) === 1) return undefined;
    const nth = seen.get(value) ?? 0;
    seen.set(value, nth + 1);
    return String.fromCharCode(97 + (nth % 26));
  });
}

/**
 * The places cards can be, plus the running totals. A sort changes `array`,
 * `output`, `buckets`, `counts` and `values` directly, counts its work with
 * `move` and `compare`, and calls `snap` after each small step.
 */
export function createWorld(input: number[]) {
  const tags = tagRepeats(input);
  const cards: Card[] = input.map((value, id) => ({ id, value, tag: tags[id] }));
  const steps: DistStep[] = [];
  let comparisons = 0;
  let moves = 0;

  const world = {
    cards,
    /** The array as the picture shows it. Set a slot to undefined when its card leaves. */
    array: [...cards] as (Card | undefined)[],
    /** What the array holds in the real program. */
    values: [...input],
    output: undefined as (Card | undefined)[] | undefined,
    buckets: undefined as { label: string; range?: string; cards: Card[] }[] | undefined,
    counts: undefined as { title: string; cells: number[]; scale: number } | undefined,
    steps,
    compare() {
      comparisons++;
    },
    move(howMany = 1) {
      moves += howMany;
    },
    snap(options: SnapOptions) {
      const view = (card: Card | undefined): CardView | undefined =>
        card && { ...card, mark: options.marks?.[card.id] ?? options.allCards ?? 'idle' };
      steps.push({
        values: [...world.values],
        array: world.array.map(view),
        pointers: options.pointers ?? {},
        counts: world.counts && {
          title: world.counts.title,
          scale: world.counts.scale,
          cells: world.counts.cells.map((value, index) => ({ value, mark: options.countMarks?.[index] ?? 'idle' })),
        },
        output: world.output?.map(view),
        outputPointers: options.outputPointers,
        buckets: world.buckets?.map((bucket, index) => ({
          label: bucket.label,
          range: bucket.range,
          cards: bucket.cards.map((card) => view(card)!),
          mark: options.bucketMarks?.[index] ?? 'idle',
        })),
        place: options.place,
        digits: options.digits,
        note: options.note,
        line: options.line,
        comparisons,
        moves,
      });
    },
  };
  return world;
}

export type World = ReturnType<typeof createWorld>;

/** The picture before the first step: every card in the array, nothing counted, nothing highlighted. */
export function startOf(first: DistStep): DistStep {
  return {
    ...first,
    array: first.array.map((card) => card && { ...card, mark: 'idle' as const }),
    pointers: {},
    outputPointers: undefined,
    counts: first.counts && { ...first.counts, blank: true },
    buckets: first.buckets?.map((bucket) => ({ ...bucket, mark: 'idle' as const })),
    place: undefined,
    note: '',
    line: -1,
    comparisons: 0,
    moves: 0,
  };
}

/** A card as the picture labels it: "7", or "7a" when the value appears more than once. */
export const cardName = (card: Card) => `${card.value}${card.tag ?? ''}`;

/** "3", "3 and 7", "3, 7 and 9". */
export function listOf(items: (string | number)[]): string {
  if (items.length <= 1) return items.join('');
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1]}`;
}

export const randomInt = (low: number, high: number) => low + Math.floor(Math.random() * (high - low + 1));

/** Reads "5, 3, 8" into numbers, or explains what is wrong with it. */
export function parseValues(text: string, limits: { count: number; max: number }): { values?: number[]; error?: string } {
  const parts = text.split(/[\s,]+/).filter(Boolean);
  if (parts.length === 0) return { error: 'Enter some numbers, separated by commas.' };
  if (parts.length > limits.count) return { error: `Use at most ${limits.count} numbers so the picture fits.` };
  const values = parts.map(Number);
  const bad = parts.find((part, i) => !/^\d+$/.test(part) || values[i] > limits.max);
  if (bad !== undefined) return { error: `"${bad}" is not a whole number from 0 to ${limits.max}.` };
  return { values };
}
