// The recursion and backtracking pack: the call stack on its own, the Tower
// of Hanoi, subsets and permutations, N-Queens and a Sudoku solver. Each is a
// function that calls itself, and the backtracking ones undo a choice when it
// leads nowhere.

import type { PackTopic } from '../../topic';
import { HANOI_SUMMARY, HanoiPage } from './HanoiPage';
import { PERMUTATIONS_SUMMARY, PermutationsPage } from './PermutationsPage';
import { QUEENS_SUMMARY, QueensPage } from './QueensPage';
import { RECURSION_SUMMARY, RecursionPage } from './RecursionPage';
import { SUDOKU_SUMMARY, SudokuPage } from './SudokuPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'recursion',
    name: 'Recursion and the call stack',
    group: 'Recursion and backtracking',
    summary: RECURSION_SUMMARY,
    keywords: 'recursion recursive function call stack frame base case factorial sum list stack overflow return',
    render: () => <RecursionPage />,
  },
  {
    id: 'tower-of-hanoi',
    name: 'Tower of Hanoi',
    group: 'Recursion and backtracking',
    summary: HANOI_SUMMARY,
    keywords: 'towers hanoi discs disks pegs recursion recursive call stack 2^n lucas brahma puzzle',
    render: () => <HanoiPage />,
  },
  {
    id: 'permutations',
    name: 'Subsets and permutations',
    group: 'Recursion and backtracking',
    summary: PERMUTATIONS_SUMMARY,
    keywords: 'subsets power set permutations orderings arrangements combinations recursion tree backtracking include exclude n factorial',
    render: () => <PermutationsPage />,
  },
  {
    id: 'n-queens',
    name: 'N-Queens',
    group: 'Recursion and backtracking',
    summary: QUEENS_SUMMARY,
    keywords: 'eight queens 8 queens chess board backtracking attack diagonal column constraint search',
    render: () => <QueensPage />,
  },
  {
    id: 'sudoku',
    name: 'Sudoku solver',
    group: 'Recursion and backtracking',
    summary: SUDOKU_SUMMARY,
    keywords: 'sudoku puzzle grid backtracking brute force constraint row column box undo',
    render: () => <SudokuPage />,
  },
];
