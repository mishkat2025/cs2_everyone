// The previews for recursion and backtracking: the call stack of factorial, the Tower of Hanoi, every ordering
// of three letters, four queens on a small board and a nearly finished Sudoku. Each one is a short run of the
// topic's own trace (the same function its page plays), drawn small.

import { runHanoi } from '../../packs/backtracking/hanoi';
import { runQueens } from '../../packs/backtracking/queens';
import { runRecursion } from '../../packs/backtracking/recursion';
import { runChoices, type ChoiceNode } from '../../packs/backtracking/subsets';
import { parsePuzzle, runSudoku } from '../../packs/backtracking/sudoku';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Line, PAD, WIDTH, fill, type Tone } from '../parts';

export const ids = ['recursion', 'tower-of-hanoi', 'permutations', 'n-queens', 'sudoku'];

/** factorial(4): four calls go down and four answers come back, which with the empty start is exactly nine frames. */
export const FACTORIAL_OF = 4;
/** Three discs: seven moves, enough to see the small discs step aside for the big one and come back. */
export const DISCS = 3;
/** Three letters have six orderings: the smallest tree that still shows going back up to try another letter. */
export const ITEMS = ['a', 'b', 'c'];
/** The smallest board with a solution. The search has to take queens off again before it finds it. */
export const QUEENS = 4;
/**
 * A nearly finished puzzle with five empty cells, so every cell the solver fills can be seen. The first empty
 * cell takes a 3 that fits for now, the cell next to it then runs out of digits, and the solver has to come
 * back and change the 3: one undo, early on.
 */
export const PUZZLE = [
  '..4678912',
  '672195348',
  '198342567',
  '859761423',
  '4268.3791',
  '713924856',
  '961537.84',
  '287419635',
  '.45286179',
].join('');

interface RecursionFrame {
  kind: 'recursion';
  /** The number each call was given, first call first. */
  args: number[];
  /** How many calls have been made so far. */
  made: number;
  /** How many calls are on the stack. The top one is running. */
  depth: number;
  /** What each call returned, or null if it has not returned yet. */
  returned: (number | null)[];
}
interface HanoiFrame {
  kind: 'hanoi';
  discs: number;
  /** The discs on each peg, from the bottom up. */
  pegs: number[][];
  /** The disc moved in this frame. */
  moved?: number;
  solved: boolean;
}
interface ChoiceFrame {
  kind: 'choices';
  items: string[];
  nodes: ChoiceNode[];
  leaves: number;
  /** The node the search is at. */
  node: number;
  /** Every node up to this id has been visited. */
  reached: number;
  /** The leaves whose ordering has been recorded. */
  recorded: number[];
}
interface QueensFrame {
  kind: 'queens';
  n: number;
  /** The column of the queen in each row that has one, top row first. */
  queens: number[];
  /** A square that was tried and turned down, and the row of the queen that attacks it. */
  rejected?: { row: number; col: number; by: number };
  /** The queen taken off the board in this frame. */
  removed?: { row: number; col: number };
  solved: boolean;
}
interface SudokuFrame {
  kind: 'sudoku';
  /** The 81 cells in reading order, 0 for empty. */
  grid: number[];
  /** Which cells the puzzle gave. */
  given: boolean[];
  /** The cell a digit was just turned down for, and the cell that already holds that digit. */
  rejected?: { cell: number; by: number };
  /** The cell just cleared again. */
  cleared?: number;
}

export type BacktrackingFrame = RecursionFrame | HanoiFrame | ChoiceFrame | QueensFrame | SudokuFrame;

function recursionFrames(): RecursionFrame[] {
  const trace = runRecursion('factorial', FACTORIAL_OF);
  // A call is written "factorial(4)": the number inside is what the picture shows.
  const args = trace.rows.map((row) => Number(row.name.match(/\d+/)![0]));
  const start: RecursionFrame = { kind: 'recursion', args, made: 0, depth: 0, returned: args.map(() => null) };
  return [start, ...trace.steps.map((step): RecursionFrame => ({ kind: 'recursion', args, made: step.calls, depth: step.depth, returned: step.returned }))];
}

function hanoiFrames(): HanoiFrame[] {
  const { steps } = runHanoi(DISCS);
  const frameOf = (step: (typeof steps)[number], solved = false): HanoiFrame => ({ kind: 'hanoi', discs: DISCS, pegs: step.pegs, moved: solved ? undefined : step.moved?.disc, solved });
  // The first step is the first call, before any disc has moved. Then every move, then the finished tower.
  return [frameOf(steps[0]), ...steps.filter((step) => step.kind === 'move').map((step) => frameOf(step)), frameOf(steps[steps.length - 1], true)];
}

function choiceFrames(): ChoiceFrame[] {
  const trace = runChoices('orderings', ITEMS);
  const frameOf = (node: number, reached: number, results: number): ChoiceFrame => ({
    kind: 'choices',
    items: trace.items,
    nodes: trace.nodes,
    leaves: trace.leaves,
    node,
    reached,
    recorded: trace.results.slice(0, results).map((result) => result.leaf),
  });
  const last = trace.steps[trace.steps.length - 1];
  // The untouched tree, then the moment each ordering is recorded, then the search back at the top.
  return [frameOf(0, 0, 0), ...trace.steps.filter((step) => step.kind === 'record').map((step) => frameOf(step.node, step.reached, step.results)), frameOf(last.node, last.reached, last.results)];
}

function queensFrames(): QueensFrame[] {
  const { n, steps } = runQueens(QUEENS, 'first');
  const start: QueensFrame = { kind: 'queens', n, queens: [], solved: false };
  return [
    start,
    ...steps.map(
      (step): QueensFrame => ({
        kind: 'queens',
        n,
        queens: step.queens,
        rejected: step.kind === 'reject' && step.tried && step.attack ? { ...step.tried, by: step.attack.row } : undefined,
        removed: step.removed,
        solved: step.kind === 'solution',
      }),
    ),
  ];
}

function sudokuFrames(): SudokuFrame[] {
  const puzzle = parsePuzzle(PUZZLE).value!;
  const given = Array.from(puzzle, (digit) => digit !== 0);
  const start: SudokuFrame = { kind: 'sudoku', grid: Array.from(puzzle), given };
  const { steps } = runSudoku(puzzle);
  // Most steps are digits turned down, which change nothing in a picture without digits. The preview keeps
  // every cell filled in and every undo, and the one refusal just before an undo: the moment a cell runs out.
  // The closing "solved" step is left out because its grid is the same as the last cell filled in.
  const shown = steps.filter((step, i) => step.kind === 'place' || step.kind === 'undo' || (step.kind === 'reject' && steps[i + 1]?.kind === 'undo'));
  return [
    start,
    ...shown.map(
      (step): SudokuFrame => ({
        kind: 'sudoku',
        grid: Array.from(step.grid),
        given,
        rejected: step.kind === 'reject' && step.conflict ? { cell: step.cell, by: step.conflict.cell } : undefined,
        cleared: step.cleared,
      }),
    ),
  ];
}

function frames(id: string): BacktrackingFrame[] | undefined {
  if (id === 'recursion') return sample<BacktrackingFrame>(recursionFrames());
  if (id === 'tower-of-hanoi') return sample<BacktrackingFrame>(hanoiFrames());
  if (id === 'permutations') return sample<BacktrackingFrame>(choiceFrames());
  if (id === 'n-queens') return sample<BacktrackingFrame>(queensFrames());
  if (id === 'sudoku') return sample<BacktrackingFrame>(sudokuFrames());
  return undefined;
}

/**
 * The call stack, growing upwards. A call that is running is yellow, one that is waiting is grey, and one that
 * has returned is dim with its answer in green beside it. The bottom answer is the result. A call that has not
 * been made yet is an empty dim slot, so the picture shows the stack's place before the first call.
 */
function RecursionPicture({ frame }: { frame: RecursionFrame }) {
  const height = 9;
  const top = (call: number) => 41 - call * (height + 2);
  return (
    <Canvas>
      {frame.args.map((arg, call) => {
        const answer = frame.returned[call];
        const made = call < frame.made;
        const tone: Tone = !made || answer !== null ? 'faint' : call === frame.depth - 1 ? 'look' : 'idle';
        return (
          <g key={call}>
            <Box x={10} y={top(call)} w={26} h={height} tone={tone} text={made ? arg : undefined} size={7} opacity={made ? 1 : 0.5} />
            <Box x={44} y={top(call)} w={26} h={height} tone="done" text={answer ?? ''} size={7} opacity={answer === null ? 0 : 1} />
          </g>
        );
      })}
    </Canvas>
  );
}

/** Three pegs and the discs on them. The disc that just moved is pink; the finished tower is green. */
function HanoiPicture({ frame }: { frame: HanoiFrame }) {
  const centre = (peg: number) => 17 + peg * 23;
  const floor = 47;
  const width = (disc: number) => 4 + disc * 6;
  const places = frame.pegs.flatMap((peg, at) => peg.map((disc, level) => ({ disc, at, level }))).sort((a, b) => a.disc - b.disc);
  return (
    <Canvas>
      {frame.pegs.map((_, peg) => (
        <Line key={`peg${peg}`} from={[centre(peg), 16]} to={[centre(peg), floor]} tone="faint" width={2} />
      ))}
      <Line from={[PAD, floor]} to={[WIDTH - PAD, floor]} tone="idle" width={2} />
      {places.map(({ disc, at, level }) => (
        <Box
          key={disc}
          w={width(disc)}
          h={7}
          tone={frame.solved ? 'done' : disc === frame.moved ? 'move' : 'plain'}
          slide={{ x: centre(at) - width(disc) / 2, y: floor - 1 - (level + 1) * 8 }}
        />
      ))}
    </Canvas>
  );
}

/**
 * The tree of calls on top: a dot for each call, yellow along the path the search is on, green for an ordering
 * that has been recorded. Underneath, the three letters slide into the order the search is holding.
 */
function ChoicePicture({ frame }: { frame: ChoiceFrame }) {
  const { nodes } = frame;
  const x = (node: ChoiceNode) => 11 + (node.x * (WIDTH - 22)) / Math.max(frame.leaves - 1, 1);
  const y = (node: ChoiceNode) => 9 + node.depth * 8;
  const path = new Set<number>();
  for (let id: number | null = frame.node; id !== null; id = nodes[id].parent) path.add(id);
  const toneOf = (node: ChoiceNode): Tone =>
    frame.recorded.includes(node.id) ? 'done' : path.has(node.id) && frame.reached > 0 ? 'look' : node.id <= frame.reached && frame.reached > 0 ? 'idle' : 'faint';
  const chosen = nodes[frame.node].chosen;
  const row = { width: 14, x: (place: number) => 17 + place * 16 };
  return (
    <Canvas>
      {nodes.map((node) => {
        const parent = node.parent === null ? undefined : nodes[node.parent];
        return parent && <Line key={node.id} from={[x(parent), y(parent)]} to={[x(node), y(node)]} tone={node.id <= frame.reached ? 'idle' : 'faint'} />;
      })}
      {nodes.map((node) => (
        <circle key={node.id} cx={x(node)} cy={y(node)} r={2.6} className={`preview-colour ${fill[toneOf(node)]}`} />
      ))}
      {frame.items.map((item, at) => {
        const place = chosen.indexOf(item);
        // A letter that has not been picked waits in its own place, dim.
        return <Box key={item} w={row.width} h={10} tone={place < 0 ? 'faint' : 'plain'} text={item} size={8} slide={{ x: row.x(place < 0 ? at : place), y: 40 }} />;
      })}
    </Canvas>
  );
}

/**
 * The board, one queen to a row. A square that was tried and is attacked is red, and the queen that attacks it
 * yellow; a queen being taken off again is pink; the four queens of the solution are green.
 */
function QueensPicture({ frame }: { frame: QueensFrame }) {
  const cell = 10;
  // Whole pixels, so the squares stay sharp at this size.
  const left = Math.floor((WIDTH - frame.n * cell - (frame.n - 1)) / 2);
  const top = 6;
  const at = (i: number) => i * (cell + 1);
  const rows = Array.from({ length: frame.n }, (_, i) => i);
  const { rejected, removed } = frame;
  return (
    <Canvas>
      {rows.map((row) =>
        rows.map((col) => (
          <Box key={`${row}-${col}`} x={left + at(col)} y={top + at(row)} w={cell} h={cell} tone={rejected && rejected.row === row && rejected.col === col ? 'danger' : 'faint'} />
        )),
      )}
      {rows.map((row) => {
        const gone = removed?.row === row;
        const col = gone ? removed.col : frame.queens[row];
        if (col === undefined) return null;
        const tone: Tone = gone ? 'move' : frame.solved ? 'done' : rejected?.by === row ? 'look' : 'done';
        return (
          <g key={`queen${row}`} className="preview-move" style={{ transform: `translate(${left + at(col) + cell / 2}px, ${top + at(row) + cell / 2}px)`, opacity: gone ? 0.6 : 1 }}>
            <circle r={3.6} className={`preview-colour ${fill[tone]}`} />
          </g>
        );
      })}
    </Canvas>
  );
}

/**
 * The whole grid, too small for digits: a given cell is grey, an empty one dim, one the solver has filled green.
 * A cell whose digit was just turned down is red and the cell that rules it out yellow; a cell just cleared is pink.
 */
function SudokuPicture({ frame }: { frame: SudokuFrame }) {
  const cell = 4;
  // A thin gap between cells and a wider one between the three-by-three boxes. The grid is 42 units square.
  const at = (i: number) => i * (cell + 0.5) + Math.floor(i / 3);
  const size = at(8) + cell;
  const left = (WIDTH - size) / 2;
  const top = (56 - size) / 2;
  const toneOf = (index: number): Tone => {
    if (frame.rejected?.cell === index) return 'danger';
    if (frame.rejected?.by === index) return 'look';
    if (frame.cleared === index) return 'move';
    if (frame.given[index]) return 'idle';
    return frame.grid[index] === 0 ? 'faint' : 'done';
  };
  return (
    <Canvas>
      {frame.grid.map((_, index) => (
        <rect key={index} x={left + at(index % 9)} y={top + at(Math.floor(index / 9))} width={cell} height={cell} rx={0.8} className={`preview-colour ${fill[toneOf(index)]}`} />
      ))}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as BacktrackingFrame;
  if (one.kind === 'recursion') return <RecursionPicture frame={one} />;
  if (one.kind === 'hanoi') return <HanoiPicture frame={one} />;
  if (one.kind === 'choices') return <ChoicePicture frame={one} />;
  if (one.kind === 'queens') return <QueensPicture frame={one} />;
  return <SudokuPicture frame={one} />;
}

export const kit: PreviewKit = { frames, Picture };
