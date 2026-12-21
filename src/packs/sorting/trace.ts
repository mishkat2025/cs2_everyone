// Wraps the steps of counting, radix and bucket sort in the shared trace shape (engine/trace.ts). Nothing is
// recomputed: each sort's own `run` stays the only place where its steps are made, and the trace only reads them.
//
// Shell, cocktail shaker and comb sort are drawn by the shared array page, which wraps their steps with the
// shared array adapter (dsa/trace.ts). Their steps have the same shape as bubble sort's, so they need no adapter
// of their own; trace.test.ts checks that adapter's events and counters against these three sorts.

import type { Trace, TraceStep } from '../../engine/trace';
import { cardName, listOf, startOf, type CardView, type DistStep, type DistributionSort } from './distribution';

export type DistEvent =
  | { type: 'move'; values: number }
  | { type: 'compare' }
  | { type: 'count'; cells: number[] }
  | { type: 'note' };

export type DistTrace = Trace<{ values: number[]; option?: number }, DistStep, DistEvent>;

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
const sameCells = (a: DistStep, b: DistStep) =>
  (a.counts?.cells ?? []).map((cell) => cell.value).join() === (b.counts?.cells ?? []).map((cell) => cell.value).join();
const ids = (cards: CardView[]) => cards.map((card) => card.id).join();

/**
 * What the step did, as data: a move or a comparison when the step's own totals went up, and a count update when
 * the step marks a count cell as just changed (counting sort marks the cell it adds to or takes 1 from, even when
 * adding 0 leaves its number as it was).
 */
function eventOf(step: DistStep, before: DistStep): DistEvent {
  if (step.moves > before.moves) return { type: 'move', values: step.moves - before.moves };
  if (step.comparisons > before.comparisons) return { type: 'compare' };
  const updated = step.counts?.cells.flatMap((cell, i) => (cell.mark === 'moved' ? [i] : [])) ?? [];
  if (updated.length > 0) return { type: 'count', cells: updated };
  return { type: 'note' };
}

/** "position 3", "positions 3 and 4", "positions 3 to 6". */
const span = (from: number, to: number) => (from === to ? `position ${from}` : to === from + 1 ? `positions ${from} and ${to}` : `positions ${from} to ${to}`);

/**
 * What the array slots hold once values have come back into them, as the picture labels the cards. While some
 * slots are still empty (their values are away in a bucket or in the output), only the filled ones are named:
 * the program's array still holds old values there, but the picture shows those slots empty.
 */
function arrayLine(step: DistStep, before: DistStep): string | undefined {
  const arrived = step.array.some((card, i) => card && card.id !== before.array[i]?.id);
  if (!arrived) return undefined;
  const filled = step.array.flatMap((card, i) => (card ? [i] : []));
  const empty = step.array.length - filled.length;
  const names = filled.map((i) => cardName(step.array[i]!));
  if (empty === 0) return `The array now holds ${names.join(', ')}.`;
  const rest = `${count(empty, 'position is', 'positions are')} still empty`;
  const contiguous = filled.every((p, j) => j === 0 || p === filled[j - 1] + 1);
  if (contiguous) {
    const where = span(filled[0], filled.at(-1)!);
    return `${where[0].toUpperCase()}${where.slice(1)} of the array now ${filled.length === 1 ? 'holds' : 'hold'} ${listOf(names)}, and ${rest}.`;
  }
  return `The array now holds ${listOf(filled.map((p, j) => `${names[j]} at position ${p}`))}, and ${rest}.`;
}

// The only step note that points at the picture: radix sort's first pass says the digit is underlined on each
// card. The text version leaves that clause out; the note under the picture keeps it.
const withoutPicture = (note: string) => note.replace(', underlined on each card.', '.');

/** The step's own sentence, plus what now sits where, so the text says what the picture shows. */
function sentence(step: DistStep, before: DistStep, event: DistEvent): string {
  const parts = [withoutPicture(step.note)];
  if (step.counts && (event.type === 'count' || !sameCells(step, before))) {
    const cells = step.counts.cells.map((cell) => cell.value);
    parts.push(`count now holds ${cells.join(', ')} for the values 0 to ${cells.length - 1}.`);
  }
  step.buckets?.forEach((bucket, i) => {
    const old = before.buckets?.[i]?.cards ?? [];
    if (bucket.cards.length > 0 && ids(bucket.cards) !== ids(old)) parts.push(`Bucket ${bucket.label} now holds ${listOf(bucket.cards.map(cardName))}.`);
  });
  const line = arrayLine(step, before);
  if (line) parts.push(line);
  return parts.join(' ');
}

export function distributionTrace(sort: DistributionSort, values: number[], steps: DistStep[], option?: number): DistTrace {
  const initial: DistStep = steps.length > 0 ? startOf(steps[0]) : { values, array: [], pointers: {}, note: '', line: -1, comparisons: 0, moves: 0 };
  const hasCounts = steps.some((step) => step.counts);
  let countUpdates = 0;

  const traceSteps = steps.map((step, i): TraceStep<DistStep, DistEvent> => {
    const before = i === 0 ? initial : steps[i - 1];
    const event = eventOf(step, before);
    if (event.type === 'count') countUpdates++;
    const text = sentence(step, before, event);
    return {
      index: i + 1,
      event,
      change: step,
      counters: { comparisons: step.comparisons, moves: step.moves, ...(hasCounts ? { countUpdates } : {}) },
      explain: { what: step.note },
      a11y: text,
    };
  });

  const last = steps.at(-1);
  const stats = traceSteps.at(-1)?.counters ?? { comparisons: 0, moves: 0 };
  return {
    id: sort.id,
    version: 1,
    input: { values, option },
    initial,
    steps: traceSteps,
    result: {
      summary: !last
        ? 'There is nothing to do.'
        : `Sorted: ${last.values.join(', ')}. ${
            last.comparisons === 0 ? 'No two values were compared' : `It took ${count(last.comparisons, 'comparison', 'comparisons')}`
          }, and values were moved ${count(last.moves, 'time', 'times')}.`,
      stats,
    },
  };
}
