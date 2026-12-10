// Coin change: the fewest coins that add up to an amount, with as many of
// each coin as you like. A one-row table holds the answer for every amount
// from 0 up; each amount tries every coin on top of a smaller amount that is
// already worked out. The coins are read back at the end.

import { copyGrid, type Cell, type Grid, type Link, type TableStep } from './table';

export const MAX_COINS = 5;
export const MAX_COIN = 15;
export const MAX_AMOUNT = 15;

/** What one coin gave for the amount being worked out: a number of coins, "none" if the rest cannot be made, "big" if the coin is too big. */
export type TryResult = number | 'none' | 'big' | null;

export interface CoinStep extends TableStep {
  /** The amount being worked out, and the coin being tried. */
  amount?: number;
  coin?: number;
  /** For every coin, what it gave for this amount so far (null: not tried yet). */
  tries: TryResult[];
  /** The coin that gives the best count so far for this amount. */
  bestCoin?: number;
  links: Link[];
  /** Amounts up to this one have their final answer. */
  settled: number;
  /** Coins read back by the walk so far. */
  picked: number[];
}

export interface CoinTrace {
  coins: number[];
  amount: number;
  /** Fewest coins for every amount 0 ... amount (Infinity where it cannot be made). */
  best: number[];
  /** The last coin used for every amount (0 where there is none). */
  last: number[];
  /** The coins of the answer in the order the walk reads them back, or null if the amount cannot be made. */
  answer: number[] | null;
  steps: CoinStep[];
}

export const coinPseudocode = [
  'best[0] = 0',
  'best[a] = ∞ for every amount a from 1 to A',
  'for a from 1 to A:',
  '  for each coin c with c <= a:',
  '    if best[a - c] + 1 < best[a]:',
  '      best[a] = best[a - c] + 1;  last[a] = c',
  'if best[A] is ∞: return "cannot be made"',
  'while A > 0: take coin last[A];  A = A - last[A]',
];

/** "1 coin", "3 coins". */
export const coinsWord = (count: number) => `${count} coin${count === 1 ? '' : 's'}`;

/** Fills the table for these coins up to the amount and reads back the coins, recording every step. */
export function runCoinChange(coinList: number[], amount: number): CoinTrace {
  const coins = [...new Set(coinList)].sort((x, y) => x - y);
  const A = amount;
  const best: number[] = Array<number>(A + 1).fill(Infinity);
  const last: number[] = Array<number>(A + 1).fill(0);
  const steps: CoinStep[] = [];
  const grid = (): Grid => [[...best]];
  const none = { tries: coins.map((): TryResult => null), links: [] as Link[], picked: [] as number[], reads: [] as Cell[], path: [] as Cell[], settled: 0 };

  best[0] = 0;
  steps.push({
    ...none,
    note: 'best[0] = 0: making an amount of 0 needs no coins at all.',
    line: 0,
    table: [[0, ...Array<null>(A).fill(null)]],
    current: [[0, 0]],
  });
  steps.push({
    ...none,
    note: `Every other amount starts at ∞, meaning "not made yet". Any real way of making it will beat ∞.`,
    line: 1,
    table: grid(),
    current: Array.from({ length: A }, (_, a): Cell => [0, a + 1]),
  });

  for (let a = 1; a <= A; a++) {
    const tries: TryResult[] = coins.map((c) => (c > a ? 'big' : null));
    const usable = coins.filter((c) => c <= a);
    if (usable.length === 0) {
      steps.push({
        ...none,
        tries: [...tries],
        note: `Amount ${a}: every coin is bigger than ${a}, so nothing can be tried and best[${a}] stays ∞.`,
        line: 3,
        table: grid(),
        current: [[0, a]],
        amount: a,
        settled: a,
      });
      continue;
    }
    usable.forEach((c, k) => {
      const index = coins.indexOf(c);
      const before = best[a - c];
      let note: string;
      let line = 4;
      if (before === Infinity) {
        tries[index] = 'none';
        note = `Coin ${c} for amount ${a}: the rest, ${a - c}, cannot be made, so coin ${c} does not help.`;
      } else {
        const count = before + 1;
        tries[index] = count;
        if (count < best[a]) {
          note = `Coin ${c} for amount ${a}: best[${a - c}] + 1 = ${before} + 1 = ${coinsWord(count)}, better than ${best[a] === Infinity ? '∞' : best[a]}. So best[${a}] = ${count} for now.`;
          best[a] = count;
          last[a] = c;
          line = 5;
        } else {
          note = `Coin ${c} for amount ${a}: best[${a - c}] + 1 = ${before} + 1 = ${coinsWord(count)}, no better than ${best[a]}.`;
        }
      }
      if (k === usable.length - 1) {
        const lastTry = usable.length === 1 ? `No other coin fits` : `That was the last coin to try`;
        note +=
          best[a] === Infinity
            ? ` ${lastTry}, so amount ${a} cannot be made.`
            : ` ${lastTry}: best[${a}] = ${best[a]}, with coin ${last[a]} as the last coin.`;
      }
      steps.push({
        tries: [...tries],
        note,
        line,
        table: grid(),
        current: [[0, a]],
        reads: [[0, a - c]],
        path: [],
        links: [{ from: [0, a - c], to: [0, a], tone: 'read' }],
        picked: [],
        settled: k === usable.length - 1 ? a : a - 1,
        amount: a,
        coin: c,
        bestCoin: last[a] || undefined,
      });
    });
  }

  const table = copyGrid(grid());
  const after = { ...none, settled: A };
  if (best[A] === Infinity) {
    steps.push({
      ...after,
      note: `best[${A}] is still ∞: no mix of the coins ${coins.join(', ')} adds up to ${A}.`,
      line: 6,
      table,
      current: [[0, A]],
    });
    return { coins, amount: A, best, last, answer: null, steps };
  }

  // The walk back: follow the last coin of each amount down to 0.
  const picked: number[] = [];
  const path: Cell[] = [[0, A]];
  let a = A;
  steps.push({
    ...after,
    note: `The table is full: amount ${A} needs ${coinsWord(best[A])}. To see which, follow the last coin noted under each amount, starting from ${A}.`,
    line: 7,
    table,
    current: [[0, A]],
  });
  while (a > 0) {
    const c = last[a];
    picked.push(c);
    steps.push({
      ...after,
      note: `The last coin for amount ${a} was ${c}. Take it, which leaves ${a} − ${c} = ${a - c}.`,
      line: 7,
      table,
      current: [[0, a]],
      path: [...path, [0, a - c]],
      links: [{ from: [0, a], to: [0, a - c], tone: 'path' }],
      picked: [...picked],
    });
    a -= c;
    path.push([0, a]);
  }
  steps.push({
    ...after,
    note: `Amount 0 reached. ${picked.join(' + ')} = ${A}: ${coinsWord(picked.length)}, the fewest possible.`,
    line: 7,
    table,
    current: [],
    path: [...path],
    picked: [...picked],
  });

  return { coins, amount: A, best, last, answer: picked, steps };
}

/** The greedy shortcut: always take the biggest coin that still fits. Returns the coins, and whether it reached the amount. */
export function greedyCoins(coinList: number[], amount: number): { coins: number[]; complete: boolean } {
  const coins = [...new Set(coinList)].sort((x, y) => y - x);
  const taken: number[] = [];
  let left = amount;
  for (const c of coins) {
    while (c <= left) {
      taken.push(c);
      left -= c;
    }
  }
  return { coins: taken, complete: left === 0 };
}
