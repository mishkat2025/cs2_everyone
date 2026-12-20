// The previews for the dynamic programming topics. Each one is a miniature run of the topic's own steps:
// a table that fills in cell by cell and is then walked back in green, a tree of calls where the memo cuts
// branches off, a row of amounts with the coins tried on it, and bars with the length of the rising run
// that ends at each.

import { runCoinChange, type CoinStep } from '../../packs/dp/coinChange';
import { runEditDistance, type EditStep } from '../../packs/dp/editDistance';
import { runFib } from '../../packs/dp/fibonacci';
import { nameItems, runKnapsack, type KnapsackStep } from '../../packs/dp/knapsack';
import { runLcs, type LcsStep } from '../../packs/dp/lcs';
import { runLis } from '../../packs/dp/lis';
import { show, type Cell, type TableStep } from '../../packs/dp/table';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, HEIGHT, Label, Line, PAD, WIDTH, slots, type Tone } from '../parts';

export const ids = ['fibonacci', 'longest-common-subsequence', 'edit-distance', 'knapsack', 'coin-change', 'longest-increasing-subsequence'];

// ---------- The fixed inputs ----------

/** fib(4) with a memo: nine calls in the full tree, small enough to draw, and two of them are never made. */
export const FIB_N = 4;
/** Two short words that share three letters in order, so the walk back has something to find. */
export const LCS_WORDS = ['CAT', 'CART'] as const;
/** One replace and one insert: the walk back takes a diagonal step and a sideways one. */
export const EDIT_WORDS = ['SIT', 'SEAT'] as const;
/** Three items and a bag of 4: the best choice (A and C) skips the item in the middle. */
export const KNAPSACK = { weights: [1, 2, 3], values: [2, 3, 4], capacity: 4 };
/** The page's own example where taking the biggest coin first is wrong: 3 + 3 beats 4 + 1 + 1. */
export const COINS = { coins: [1, 3, 4], amount: 6 };
/** Five values whose longest rising run (3, 4, 5) skips two of them. */
export const LIS_VALUES = [3, 1, 4, 2, 5];

// ---------- The frames ----------

/** A letter or name beside the table. */
interface Head {
  text: string;
  tone: Tone;
}

/** A table being filled: the three table topics share this picture. */
export interface TableFrame {
  kind: 'table';
  /** The labels over columns 1, 2, 3 ... (none for the knapsack). */
  top: Head[];
  /** The labels beside rows 1, 2, 3 ... */
  side: Head[];
  cells: Tone[][];
  /** The one number shown: the cell being worked out, or the answer at the end. */
  mark?: { row: number; col: number; text: string };
}

/** The tree of calls for Fibonacci. */
export interface CallsFrame {
  kind: 'calls';
  nodes: { id: number; n: number; x: number; y: number; parent: number | null; tone: Tone; made: boolean }[];
  /** What the first call returned, once it has. */
  answer: number | null;
}

/** The row of amounts for coin change, with the coins over it. */
export interface CoinsFrame {
  kind: 'coins';
  coins: { value: number; tone: Tone }[];
  cells: { text: string; tone: Tone }[];
}

/** The values for the longest increasing subsequence, with the length of the run ending at each. */
export interface RunsFrame {
  kind: 'runs';
  bars: { value: number; len: number; tone: Tone }[];
}

export type DpFrame = TableFrame | CallsFrame | CoinsFrame | RunsFrame;

const has = (cells: Cell[], row: number, col: number) => cells.some(([r, c]) => r === row && c === col);

/** The colour of a cell, in the order the full table uses: worked out now, read, on the walk back, filled, empty. */
const cellTone = (step: TableStep, row: number, col: number): Tone =>
  has(step.current, row, col) ? 'look' : has(step.reads, row, col) ? 'plain' : has(step.path, row, col) ? 'done' : step.table[row][col] === null ? 'faint' : 'idle';

/** The table of a step as colours, with the number of the cell being worked out (or of the answer, once the walk is over). */
function tableOf(step: TableStep, top: Head[], side: Head[]): TableFrame {
  const cells = step.table.map((row, r) => row.map((_, c) => cellTone(step, r, c)));
  const [row, col] = step.current.length === 1 ? step.current[0] : step.current.length === 0 ? [cells.length - 1, cells[0].length - 1] : [-1, -1];
  const value = row < 0 ? null : step.table[row][col];
  return { kind: 'table', top, side, cells, mark: value === null ? undefined : { row, col, text: show(value) } };
}

const heads = (text: string, tone: (i: number) => Tone): Head[] => [...text].map((letter, i) => ({ text: letter, tone: tone(i) }));

function lcsFrames(): TableFrame[] {
  const [a, b] = LCS_WORDS;
  const frameOf = (step: LcsStep) =>
    tableOf(
      step,
      // A letter turns green once the walk back has put it in the answer.
      heads(b, (j) => (step.usedCols.includes(j + 1) ? 'done' : step.col === j + 1 ? 'look' : 'idle')),
      heads(a, (i) => (step.usedRows.includes(i + 1) ? 'done' : step.row === i + 1 ? 'look' : 'idle')),
    );
  return sample(runLcs(a, b).steps).map(frameOf);
}

function editFrames(): TableFrame[] {
  const [a, b] = EDIT_WORDS;
  const frameOf = (step: EditStep) => {
    // The edits found so far cover the ends of the two words: a kept letter is green, a changed one pink.
    const top: Tone[] = [...b].map((_, j) => (step.col === j + 1 ? 'look' : 'idle'));
    const side: Tone[] = [...a].map((_, i) => (step.row === i + 1 ? 'look' : 'idle'));
    let [i, j] = [a.length, b.length];
    for (const edit of [...step.edits].reverse()) {
      const tone: Tone = edit.kind === 'keep' ? 'done' : 'move';
      if (edit.from !== null) side[--i] = tone;
      if (edit.to !== null) top[--j] = tone;
    }
    return tableOf(step, heads(b, (k) => top[k]), heads(a, (k) => side[k]));
  };
  return sample(runEditDistance(a, b).steps).map(frameOf);
}

function knapsackFrames(): TableFrame[] {
  const items = nameItems(KNAPSACK.weights, KNAPSACK.values);
  const frameOf = (step: KnapsackStep) =>
    tableOf(
      step,
      [],
      // An item turns green once the walk back has put it in the bag.
      items.map((item, i) => ({ text: item.name, tone: step.chosen.includes(i) ? 'done' : step.row === i + 1 ? 'look' : 'idle' })),
    );
  return sample(runKnapsack(items, KNAPSACK.capacity).steps).map(frameOf);
}

/** Where the tree of calls is drawn: room for a dot at every edge. */
const TREE = { left: 12, right: WIDTH - 12, top: 12, bottom: HEIGHT - 12 };

function fibFrames(): CallsFrame[] {
  const trace = runFib(FIB_N, 'memo');
  const deepest = Math.max(...trace.tree.map((node) => node.depth));
  // A call that is running is yellow, one waiting for its own calls grey, a finished one green, one answered
  // from the memo blue. A call that is never made stays a faint outline.
  const tones = { ghost: 'faint', waiting: 'idle', current: 'look', done: 'done', repeat: 'move', hit: 'plain' } as const;
  return sample(trace.steps).map((step) => ({
    kind: 'calls',
    nodes: trace.tree.map((node) => ({
      id: node.id,
      n: node.n,
      x: TREE.left + (node.x / Math.max(trace.leaves - 1, 1)) * (TREE.right - TREE.left),
      y: TREE.top + (node.depth / Math.max(deepest, 1)) * (TREE.bottom - TREE.top),
      parent: node.parent,
      tone: tones[step.status[node.id]],
      made: step.status[node.id] !== 'ghost',
    })),
    answer: step.returned[0],
  }));
}

function coinFrames(): CoinsFrame[] {
  const trace = runCoinChange(COINS.coins, COINS.amount);
  const frameOf = (step: CoinStep): CoinsFrame => ({
    kind: 'coins',
    // The coin being tried is yellow. A coin the walk back has taken is green.
    coins: trace.coins.map((value) => ({ value, tone: step.coin === value ? 'look' : step.picked.includes(value) ? 'done' : 'idle' })),
    cells: step.table[0].map((value, amount) => ({ text: show(value), tone: value === Infinity && !has(step.current, 0, amount) ? 'faint' : cellTone(step, 0, amount) })),
  });
  return sample(trace.steps).map(frameOf);
}

function lisFrames(): RunsFrame[] {
  const trace = runLis(LIS_VALUES);
  return sample(trace.steps).map((step) => ({
    kind: 'runs',
    // The position being worked out is yellow, the earlier one it looks back at blue, the answer green.
    bars: trace.values.map((value, k) => ({ value, len: step.len[k] ?? 0, tone: step.chain.includes(k) ? 'done' : step.i === k ? 'look' : step.j === k ? 'plain' : 'idle' })),
  }));
}

const makers: Record<string, () => DpFrame[]> = {
  fibonacci: fibFrames,
  'longest-common-subsequence': lcsFrames,
  'edit-distance': editFrames,
  knapsack: knapsackFrames,
  'coin-change': coinFrames,
  'longest-increasing-subsequence': lisFrames,
};

function frames(id: string): DpFrame[] | undefined {
  return Object.hasOwn(makers, id) ? makers[id]() : undefined;
}

// ---------- The pictures ----------

/** A table: empty cells are faint, filled ones grey, and the letters of the two words (or the items) run along its edges. */
function Table({ frame }: { frame: TableFrame }) {
  const left = PAD + (frame.side.length ? 9 : 0);
  const top = PAD + (frame.top.length ? 9 : 0);
  const rows = frame.cells.length;
  const column = slots(frame.cells[0].length, 1, left);
  const height = (HEIGHT - PAD - top - (rows - 1)) / rows;
  const y = (row: number) => top + row * (height + 1);
  return (
    <Canvas>
      {frame.top.map((head, j) => (
        <Label key={`top-${j}`} x={column.x(j + 1) + column.width / 2} y={PAD + 6.5} text={head.text} tone={head.tone} size={8} />
      ))}
      {frame.side.map((head, i) => (
        <Label key={`side-${i}`} x={PAD + 3.5} y={y(i + 1) + height / 2 + 3} text={head.text} tone={head.tone} size={8} />
      ))}
      {frame.cells.map((row, r) =>
        row.map((tone, c) => {
          const marked = frame.mark && frame.mark.row === r && frame.mark.col === c;
          return <Box key={`${r}-${c}`} x={column.x(c)} y={y(r)} w={column.width} h={height} tone={tone} text={marked ? frame.mark!.text : undefined} size={7} />;
        }),
      )}
    </Canvas>
  );
}

/** The tree of calls: each dot is a call fib(n), and the dashed ones are calls the memo made unnecessary. */
function Calls({ frame }: { frame: CallsFrame }) {
  const byId = new Map(frame.nodes.map((node) => [node.id, node]));
  return (
    <Canvas>
      {frame.nodes.map((node) => {
        const parent = node.parent === null ? undefined : byId.get(node.parent);
        return parent && <Line key={`edge-${node.id}`} from={[parent.x, parent.y]} to={[node.x, node.y]} tone={node.made ? 'idle' : 'faint'} dashed={!node.made} />;
      })}
      {frame.nodes.map((node) => (
        <Dot key={node.id} x={node.x} y={node.y} r={5.6} tone={node.tone} text={node.n} opacity={node.made ? 1 : 0.7} />
      ))}
    </Canvas>
  );
}

/** The coins on top, and under them the fewest coins for each amount from 0 up to the one asked for. */
function Coins({ frame }: { frame: CoinsFrame }) {
  const coin = slots(frame.coins.length, 8, PAD + 10, WIDTH - PAD - 10);
  const cell = slots(frame.cells.length, 1.5);
  return (
    <Canvas>
      {frame.coins.map((one, k) => (
        <Dot key={`coin-${k}`} x={coin.x(k) + coin.width / 2} y={15} r={5.6} tone={one.tone} text={one.value} />
      ))}
      {frame.cells.map((one, amount) => (
        <Box key={amount} x={cell.x(amount)} y={29} w={cell.width} h={15} tone={one.tone} text={one.text} size={7} />
      ))}
    </Canvas>
  );
}

/** One bar per value, and under each the length of the longest rising run that ends there. */
function Runs({ frame }: { frame: RunsFrame }) {
  const bar = slots(frame.bars.length, 4, PAD + 2, WIDTH - PAD - 2);
  const tallest = Math.max(...frame.bars.map((one) => one.value));
  const floor = 39;
  return (
    <Canvas>
      {frame.bars.map((one, k) => {
        const height = 5 + (one.value / tallest) * (floor - PAD - 5);
        return (
          <g key={k}>
            <Box x={bar.x(k)} y={floor - height} w={bar.width} h={height} tone={one.tone} />
            <Label x={bar.x(k) + bar.width / 2} y={HEIGHT - PAD - 1} text={one.len} tone={one.tone} size={8} />
          </g>
        );
      })}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as DpFrame;
  switch (one.kind) {
    case 'table':
      return <Table frame={one} />;
    case 'calls':
      return <Calls frame={one} />;
    case 'coins':
      return <Coins frame={one} />;
    case 'runs':
      return <Runs frame={one} />;
  }
}

export const kit: PreviewKit = { frames, Picture };
