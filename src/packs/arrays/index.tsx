// The array pack: four more ways to search a sorted array, and four
// techniques that answer a question about an array in a single pass.

import { AlgorithmPage } from '../../dsa/AlgorithmPage';
import type { Algorithm } from '../../dsa/types';
import type { PackTopic } from '../../topic';
import { KADANE_SUMMARY, KadanePage } from './KadanePage';
import { PREFIX_SUMMARY, PrefixSumsPage } from './PrefixSumsPage';
import { exponentialSearch, interpolationSearch, jumpSearch, ternarySearch } from './searches';
import { barsTraces } from './trace';
import { slidingWindow, twoPointers } from './windows';

/** A topic drawn by the page the sorting and searching algorithms share, with this pack's text version of its steps. */
const onBars = (algorithm: Algorithm, keywords: string): PackTopic => ({
  id: algorithm.id,
  name: algorithm.name,
  group: algorithm.group,
  summary: algorithm.summary,
  keywords,
  render: () => <AlgorithmPage algorithm={algorithm} makeTrace={barsTraces[algorithm.id]} />,
});

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  onBars(jumpSearch, 'block search square root sqrt sorted'),
  onBars(interpolationSearch, 'guess position probe formula dictionary sorted uniform'),
  onBars(exponentialSearch, 'doubling galloping unbounded search sorted'),
  onBars(ternarySearch, 'two middle points thirds unimodal sorted'),
  onBars(twoPointers, 'two sum pair sorted left right pointers'),
  onBars(slidingWindow, 'window k neighbours maximum sum subarray fixed size'),
  {
    id: 'kadane',
    name: "Kadane's algorithm",
    group: 'Arrays',
    summary: KADANE_SUMMARY,
    keywords: 'maximum subarray sum largest run negative numbers dynamic programming',
    render: () => <KadanePage />,
  },
  {
    id: 'prefix-sums',
    name: 'Prefix sums',
    group: 'Arrays',
    summary: PREFIX_SUMMARY,
    keywords: 'running totals cumulative sum range sum query partial sums',
    render: () => <PrefixSumsPage />,
  },
];
