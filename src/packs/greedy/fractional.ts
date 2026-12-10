// The fractional knapsack as a trace: work out each item's value per unit of
// weight, sort by it, and fill the bag from the best down, cutting the last
// item to fit. Also the whole-items version, where the same greedy idea can
// miss the best answer, and a brute force for that version to compare with.
//
// Weights and the capacity are whole numbers, so the room left is always a
// whole number and only the last item taken is ever cut.

export const MAX_ITEMS = 8;
export const MAX_WEIGHT = 40;
export const MAX_VALUE = 200;
export const MAX_CAPACITY = 80;

export const fractionalPseudocode = [
  'for each item, work out value / weight',
  'sort the items by value per weight, highest first',
  'room = capacity of the bag',
  'for each item in that order',
  '    if room == 0: stop, the bag is full',
  '    if item.weight <= room: take all of it, room -= item.weight',
  '    else: take room / item.weight of it, room = 0',
  'return the total value taken',
];

export interface Item {
  name: string;
  weight: number;
  value: number;
}

export interface FractionalStep {
  line: number;
  note: string;
  /** How many items have their value per weight worked out. */
  rated: number;
  /** The items top to bottom, as indexes into the input. */
  order: number[];
  /** How much of each item's weight is in the bag. */
  taken: number[];
  room?: number;
  current?: number;
  value: number;
  /** Set once the bag is full or every item is in: the items left behind are then shown as left. */
  finished: boolean;
}

export interface FractionalTrace {
  items: Item[];
  capacity: number;
  order: number[];
  taken: number[];
  value: number;
  steps: FractionalStep[];
}

export const nameItems = (weights: number[], values: number[]): Item[] =>
  weights.map((weight, i) => ({ name: String.fromCharCode(65 + i), weight, value: values[i] }));

/** Value per unit of weight, with at most two decimals. */
export const ratioText = (item: Item) => num(item.value / item.weight);
export const num = (value: number) => (Number.isInteger(value) ? String(value) : String(Math.round(value * 100) / 100));

/** Item indexes from the best value per weight to the worst. Compared by cross-multiplying, so ties are exact; ties keep input order. */
export const byRatio = (items: Item[]) =>
  items.map((_, i) => i).sort((a, b) => items[b].value * items[a].weight - items[a].value * items[b].weight || a - b);

export function runFractional(items: Item[], capacity: number): FractionalTrace {
  const steps: FractionalStep[] = [];
  const input = items.map((_, i) => i);
  const order = byRatio(items);
  const taken = items.map(() => 0);
  let value = 0;
  let room: number | undefined;
  let rated = 0;
  let finished = false;
  const push = (line: number, note: string, now: number[], current?: number) =>
    steps.push({ line, note, rated, order: now, taken: [...taken], room, current, value, finished });

  items.forEach((item, i) => {
    rated = i + 1;
    push(0, `${item.name} is worth ${item.value} and weighs ${item.weight}, so each unit of its weight is worth ${item.value} / ${item.weight} = ${ratioText(item)}.`, input, i);
  });

  const same = order.every((value, i) => value === input[i]);
  push(
    1,
    `Sort by value per weight, best first: ${order.map((i) => `${items[i].name} (${ratioText(items[i])})`).join(', ')}.${same ? ' They were in that order already.' : ''} The best value for each unit of room goes in first.`,
    order,
  );

  room = capacity;
  push(2, `The bag is empty, so the room left is its whole capacity, ${capacity}.`, order);

  for (const i of order) {
    const item = items[i];
    if (room === 0) {
      finished = true;
      const left = order.slice(order.indexOf(i)).map((k) => items[k].name);
      push(4, `The bag is full, so stop. ${left.join(', ')} ${left.length === 1 ? 'stays' : 'stay'} out: ${left.length === 1 ? 'it is' : 'they are'} worth no more for each unit of weight than anything in the bag.`, order, i);
      break;
    }
    if (item.weight <= room) {
      taken[i] = item.weight;
      room -= item.weight;
      value += item.value;
      push(5, `${item.name} weighs ${item.weight}, which fits in the room left, so take all of it. That adds ${item.value}; the room left is now ${room}.`, order, i);
    } else {
      const part = room;
      const gain = (item.value * part) / item.weight;
      taken[i] = part;
      room = 0;
      value += gain;
      push(
        6,
        `${item.name} weighs ${item.weight} but only ${part} fits. Cut it: take ${part}/${item.weight} of it, worth ${item.value} × ${part}/${item.weight} = ${num(gain)}. The bag is now exactly full.`,
        order,
        i,
      );
    }
  }
  finished = true;
  push(
    7,
    `The bag holds a total value of ${num(value)}.${room === 0 ? '' : ` Every item fitted, with room ${room} to spare.`} No other filling does better: every unit of room holds the best value per weight that was left.`,
    order,
  );

  return { items, capacity, order, taken, value, steps };
}

/** The same greedy order, but items go in whole or not at all: an item that does not fit is skipped. */
export function greedyWhole(items: Item[], capacity: number): number[] {
  let room = capacity;
  const chosen: number[] = [];
  for (const i of byRatio(items)) {
    if (items[i].weight <= room) {
      chosen.push(i);
      room -= items[i].weight;
    }
  }
  return chosen;
}

/** The best whole-item choice, found by trying every subset (at most 2^8 of them). */
export function bestWhole(items: Item[], capacity: number): number[] {
  let best: number[] = [];
  let bestValue = -1;
  for (let mask = 0; mask < 1 << items.length; mask++) {
    const chosen = items.map((_, i) => i).filter((i) => mask & (1 << i));
    const weight = chosen.reduce((sum, i) => sum + items[i].weight, 0);
    const value = chosen.reduce((sum, i) => sum + items[i].value, 0);
    if (weight <= capacity && value > bestValue) {
      best = chosen;
      bestValue = value;
    }
  }
  return best;
}
