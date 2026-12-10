// Activity selection as a trace: sort the activities by finish time, then
// walk through them, taking each one that starts once the last one taken has
// finished. Also the two tempting rules that do worse (shortest first,
// earliest start first), for the comparison on the page.
//
// Two activities may touch: one that starts at 4 fits after one that ends at 4.

export const MAX_ACTIVITIES = 12;
export const MAX_TIME = 24;

export const activityPseudocode = [
  'sort the activities by finish time, earliest first',
  'last = 0 (nothing chosen yet)',
  'for each activity a in that order',
  '    if a.start >= last',
  '        choose a, last = a.finish',
  '    else skip a: it overlaps the last one chosen',
  'return the chosen activities',
];

export interface Activity {
  name: string;
  start: number;
  finish: number;
}

export type ActivityState = 'wait' | 'chosen' | 'skipped';

export interface ActivityStep {
  line: number;
  note: string;
  /** The activities top to bottom, as indexes into the input. */
  order: number[];
  state: ActivityState[];
  /** The activity decided in this step. */
  current?: number;
  /** When the last chosen activity ends, or undefined before the start line. */
  last?: number;
}

export interface ActivityTrace {
  activities: Activity[];
  sorted: number[];
  chosen: number[];
  steps: ActivityStep[];
}

const letter = (i: number) => String.fromCharCode(65 + i);

/** Names the activities A, B, C ... and checks that each one ends after it starts. */
export function makeActivities(pairs: [number, number][]): { activities?: Activity[]; error?: string } {
  if (pairs.length === 0) return { error: 'Type at least one activity, for example 1-4.' };
  for (const [start, finish] of pairs) {
    if (finish <= start) return { error: `The activity ${start}-${finish} ends before it starts. Write the start first, then a later finish, for example 1-4.` };
  }
  return { activities: pairs.map(([start, finish], i) => ({ name: letter(i), start, finish })) };
}

const span = (a: Activity) => `${a.start} to ${a.finish}`;

/** Indexes sorted by finish time; equal finishes keep the earlier start, then the input order. */
export const byFinish = (activities: Activity[]) =>
  activities.map((_, i) => i).sort((a, b) => activities[a].finish - activities[b].finish || activities[a].start - activities[b].start || a - b);

export function runActivity(activities: Activity[]): ActivityTrace {
  const steps: ActivityStep[] = [];
  const input = activities.map((_, i) => i);
  const sorted = byFinish(activities);
  const state: ActivityState[] = activities.map(() => 'wait');
  const already = sorted.every((value, i) => value === input[i]);

  steps.push({
    line: 0,
    note: already
      ? `Sort by finish time. These activities are in that order already: ${sorted.map((i) => `${activities[i].name} ends at ${activities[i].finish}`).join(', ')}.`
      : `Sort by finish time, earliest first: ${sorted.map((i) => `${activities[i].name} (${activities[i].finish})`).join(', ')}. The activity that frees the room soonest comes first.`,
    order: sorted,
    state: [...state],
  });
  let last = 0;
  steps.push({
    line: 1,
    note: 'Nothing is chosen yet, so "last", the time the room becomes free, starts at 0. Any activity can go first.',
    order: sorted,
    state: [...state],
    last,
  });

  const chosen: number[] = [];
  for (const i of sorted) {
    const a = activities[i];
    if (a.start >= last) {
      const was = last;
      state[i] = 'chosen';
      chosen.push(i);
      last = a.finish;
      steps.push({
        line: 4,
        note:
          chosen.length === 1
            ? `${a.name} runs ${span(a)} and finishes first of all. Choose it. The room is now busy until ${a.finish}.`
            : `${a.name} runs ${span(a)}. It starts at ${a.start}, ${a.start === was ? 'just as' : 'after'} the last chosen activity ends at ${was}, so it fits. Choose it: last = ${a.finish}.`,
        order: sorted,
        state: [...state],
        current: i,
        last,
      });
    } else {
      state[i] = 'skipped';
      steps.push({
        line: 5,
        note: `${a.name} runs ${span(a)}. It starts at ${a.start}, before the last chosen activity ends at ${last}, so the two overlap. Skip ${a.name}.`,
        order: sorted,
        state: [...state],
        current: i,
        last,
      });
    }
  }

  steps.push({
    line: 6,
    note: `Done: ${chosen.length} activit${chosen.length === 1 ? 'y' : 'ies'}, ${chosen.map((i) => activities[i].name).join(', ')}. Taking the one that finishes first always leaves the most time for the rest, so no choice can fit more.`,
    order: sorted,
    state: [...state],
    last,
  });

  return { activities, sorted, chosen, steps };
}

export type Rule = 'finish' | 'shortest' | 'start';

/**
 * A greedy rule in its general form: go through the activities in the
 * rule's order and take each one that overlaps nothing taken so far.
 * Only 'finish' is always best.
 */
export function greedyBy(activities: Activity[], rule: Rule): number[] {
  const key = (a: Activity) => (rule === 'finish' ? a.finish : rule === 'shortest' ? a.finish - a.start : a.start);
  const order = activities.map((_, i) => i).sort((a, b) => key(activities[a]) - key(activities[b]) || activities[a].finish - activities[b].finish || a - b);
  const taken: number[] = [];
  for (const i of order) {
    const a = activities[i];
    if (taken.every((j) => a.start >= activities[j].finish || a.finish <= activities[j].start)) taken.push(i);
  }
  return taken.sort((a, b) => activities[a].start - activities[b].start);
}
