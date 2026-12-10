// The strings pack: four ways to find a pattern in a text (naive, Knuth-Morris-Pratt,
// Rabin-Karp, Boyer-Moore-Horspool), the longest palindrome, and run-length encoding.
// Every page draws the same picture from Strip.tsx: the text as a row of letter
// boxes, with the pattern sliding along under it.

import type { PackTopic } from '../../topic';
import { HORSPOOL_SUMMARY, HorspoolPage } from './HorspoolPage';
import { KMP_SUMMARY, KmpPage } from './KmpPage';
import { NAIVE_SUMMARY, NaivePage } from './NaivePage';
import { PALINDROME_SUMMARY, PalindromePage } from './PalindromePage';
import { RABIN_KARP_SUMMARY, RabinKarpPage } from './RabinKarpPage';
import { RLE_SUMMARY, RlePage } from './RlePage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'naive-string-search',
    name: 'Naive string search',
    group: 'Strings',
    summary: NAIVE_SUMMARY,
    keywords: 'brute force pattern matching substring find indexOf sliding window',
    render: () => <NaivePage />,
  },
  {
    id: 'kmp',
    name: 'Knuth-Morris-Pratt',
    group: 'Strings',
    summary: KMP_SUMMARY,
    keywords: 'kmp failure function prefix function border partial match table pattern matching linear time',
    render: () => <KmpPage />,
  },
  {
    id: 'rabin-karp',
    name: 'Rabin-Karp',
    group: 'Strings',
    summary: RABIN_KARP_SUMMARY,
    keywords: 'rolling hash fingerprint modulus spurious hit false alarm horner pattern matching plagiarism',
    render: () => <RabinKarpPage />,
  },
  {
    id: 'boyer-moore-horspool',
    name: 'Boyer-Moore-Horspool',
    group: 'Strings',
    summary: HORSPOOL_SUMMARY,
    keywords: 'boyer moore horspool bad character rule shift table skip sublinear grep pattern matching',
    render: () => <HorspoolPage />,
  },
  {
    id: 'longest-palindrome',
    name: 'Longest palindrome',
    group: 'Strings',
    summary: PALINDROME_SUMMARY,
    keywords: 'longest palindromic substring expand around centre center mirror symmetric manacher',
    render: () => <PalindromePage />,
  },
  {
    id: 'run-length-encoding',
    name: 'Run-length encoding',
    group: 'Strings',
    summary: RLE_SUMMARY,
    keywords: 'rle compression lossless runs count decode encode fax bitmap',
    render: () => <RlePage />,
  },
];
