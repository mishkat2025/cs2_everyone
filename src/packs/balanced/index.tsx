// The balanced search trees this pack adds: one entry per page.

import { StructurePage } from '../../structures/StructurePage';
import type { Structure } from '../../structures/types';
import type { PackTopic } from '../../topic';
import { balancedTraces } from './trace';
import { avl } from './avl';
import { bTree } from './bTree';
import { redBlack } from './redBlack';

/** The structures themselves, for the tests. */
export const structures: Structure[] = [avl, redBlack, bTree];

const keywords: Record<string, string> = {
  'avl-tree': 'avl balanced binary search tree rotation balance factor height left right double rotation self-balancing',
  'red-black-tree': 'red black rb balanced binary search tree recolour rotation uncle black height treemap self-balancing',
  'b-tree': 'b-tree btree 2-3-4 tree multiway search tree split node database index file system disk page order',
};

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = structures.map((structure) => ({
  id: structure.id,
  name: structure.name,
  group: 'Balanced trees',
  summary: structure.summary,
  keywords: keywords[structure.id],
  render: () => <StructurePage structure={structure} group="Balanced trees" makeTrace={balancedTraces[structure.id as keyof typeof balancedTraces]} />,
}));
