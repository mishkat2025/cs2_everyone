// The five original data structures as topics. They share one page, StructurePage.

import { structures } from '../structures';
import { StructurePage } from '../structures/StructurePage';
import type { PackTopic } from '../topic';

/** Where the five original data structures sit in the sidebar. */
const structureGroup: Record<string, string> = {
  stack: 'Linear',
  queue: 'Linear',
  'linked-list': 'Linear',
  'binary-search-tree': 'Trees',
  'min-heap': 'Trees',
};

export const topics: PackTopic[] = structures.map((structure) => ({
  id: structure.id,
  name: structure.name,
  group: structureGroup[structure.id] ?? 'Linear',
  summary: structure.summary,
  render: () => <StructurePage structure={structure} group={structureGroup[structure.id]} />,
}));
