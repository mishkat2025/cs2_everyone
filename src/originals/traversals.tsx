// Breadth-first and depth-first search as topics. They share one page, GraphPage.

import { GraphPage } from '../graphs/GraphPage';
import { traversals } from '../graphs/traversals';
import type { PackTopic } from '../topic';

export const topics: PackTopic[] = traversals.map((traversal) => ({
  id: traversal.id,
  name: traversal.name,
  group: 'Graphs',
  summary: traversal.summary,
  render: () => <GraphPage traversal={traversal} />,
}));
