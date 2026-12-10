// The dynamic programming pack: six problems solved by filling a table, each
// drawn cell by cell, then walked back to read out the answer.

import type { PackTopic } from '../../topic';
import { COIN_SUMMARY, CoinChangePage } from './CoinChangePage';
import { EDIT_SUMMARY, EditDistancePage } from './EditDistancePage';
import { FIB_SUMMARY, FibonacciPage } from './FibonacciPage';
import { KNAPSACK_SUMMARY, KnapsackPage } from './KnapsackPage';
import { LCS_SUMMARY, LcsPage } from './LcsPage';
import { LIS_SUMMARY, LisPage } from './LisPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'fibonacci',
    name: 'Fibonacci three ways',
    group: 'Dynamic programming',
    summary: FIB_SUMMARY,
    keywords: 'fibonacci recursion memoisation memoization memo bottom-up tabulation overlapping subproblems call tree',
    render: () => <FibonacciPage />,
  },
  {
    id: 'longest-common-subsequence',
    name: 'Longest common subsequence',
    group: 'Dynamic programming',
    summary: LCS_SUMMARY,
    keywords: 'lcs subsequence diff compare strings words table traceback dna alignment',
    render: () => <LcsPage />,
  },
  {
    id: 'edit-distance',
    name: 'Edit distance',
    group: 'Dynamic programming',
    summary: EDIT_SUMMARY,
    keywords: 'levenshtein distance insert delete replace substitution spell check strings table traceback',
    render: () => <EditDistancePage />,
  },
  {
    id: 'knapsack',
    name: '0/1 knapsack',
    group: 'Dynamic programming',
    summary: KNAPSACK_SUMMARY,
    keywords: 'knapsack bag weight value capacity take skip subset optimisation table',
    render: () => <KnapsackPage />,
  },
  {
    id: 'coin-change',
    name: 'Coin change',
    group: 'Dynamic programming',
    summary: COIN_SUMMARY,
    keywords: 'coin change making fewest coins minimum greedy fails amount table',
    render: () => <CoinChangePage />,
  },
  {
    id: 'longest-increasing-subsequence',
    name: 'Longest increasing subsequence',
    group: 'Dynamic programming',
    summary: LIS_SUMMARY,
    keywords: 'lis increasing rising subsequence predecessor longest run array table',
    render: () => <LisPage />,
  },
];
