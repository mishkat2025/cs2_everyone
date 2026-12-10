// The sorting pack: three more sorts that compare and swap (shell, cocktail
// shaker, comb) and three that put values straight into place without
// comparing them (counting, radix, bucket).

import { AlgorithmPage } from '../../dsa/AlgorithmPage';
import type { Algorithm } from '../../dsa/types';
import type { PackTopic } from '../../topic';
import { bucketSort } from './bucketSort';
import { cocktailSort } from './cocktailSort';
import { combSort } from './combSort';
import { countingSort } from './countingSort';
import type { DistributionSort } from './distribution';
import { DistributionPage } from './DistributionPage';
import { radixSort } from './radixSort';
import { shellSort } from './shellSort';

/** A sort drawn as bars by the shared array page. The key gives each sort its own input box. */
const bars = (algorithm: Algorithm, keywords: string): PackTopic => ({
  id: algorithm.id,
  name: algorithm.name,
  group: algorithm.group,
  summary: algorithm.summary,
  keywords,
  render: () => <AlgorithmPage key={algorithm.id} algorithm={algorithm} />,
});

/** A sort drawn as cards that move between the array, the buckets and the output. */
const cards = (sort: DistributionSort, keywords: string): PackTopic => ({
  id: sort.id,
  name: sort.name,
  group: sort.group,
  summary: sort.summary,
  keywords,
  render: () => <DistributionPage key={sort.id} sort={sort} />,
});

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  bars(shellSort, 'shellsort gap increment insertion diminishing sub-list'),
  bars(cocktailSort, 'shaker bidirectional bubble both ways'),
  bars(combSort, 'gap shrink factor 1.3 bubble turtles'),
  cards(countingSort, 'count histogram prefix sum stable non-comparison linear time'),
  cards(radixSort, 'digit lsd buckets base 10 non-comparison linear time'),
  cards(bucketSort, 'bin scatter gather range uniform distribution'),
];
