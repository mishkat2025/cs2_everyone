// The original sorts and searches as topics. They share one page, AlgorithmPage.

import { algorithms } from '../dsa';
import { AlgorithmPage } from '../dsa/AlgorithmPage';
import type { PackTopic } from '../topic';

export const topics: PackTopic[] = algorithms.map((algorithm) => ({
  id: algorithm.id,
  name: algorithm.name,
  group: algorithm.group,
  summary: algorithm.summary,
  render: () => <AlgorithmPage algorithm={algorithm} />,
}));
