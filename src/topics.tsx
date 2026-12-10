// The list of everything the site can show. The sidebar, the home page, the
// search and the address bar all work from this one list.

import { ciphers } from './ciphers';
import { CipherPage } from './components/CipherPage';
import { algorithms } from './dsa';
import { AlgorithmPage } from './dsa/AlgorithmPage';
import { GraphPage } from './graphs/GraphPage';
import { traversals } from './graphs/traversals';
import { labs } from './labs';
import { structures } from './structures';
import { StructurePage } from './structures/StructurePage';
import type { PackTopic } from './topic';

import { topics as arrays } from './packs/arrays';
import { topics as auth } from './packs/auth';
import { topics as backtracking } from './packs/backtracking';
import { topics as balanced } from './packs/balanced';
import { topics as block } from './packs/block';
import { topics as channels } from './packs/channels';
import { topics as classical } from './packs/classical';
import { topics as dp } from './packs/dp';
import { topics as encoding } from './packs/encoding';
import { topics as graphs } from './packs/graphs';
import { topics as greedy } from './packs/greedy';
import { topics as grid } from './packs/grid';
import { topics as hashing } from './packs/hashing';
import { topics as integrity } from './packs/integrity';
import { topics as linear } from './packs/linear';
import { topics as network } from './packs/network';
import { topics as numbers } from './packs/numbers';
import { topics as passwords } from './packs/passwords';
import { topics as publickey } from './packs/publickey';
import { topics as range } from './packs/range';
import { topics as sorting } from './packs/sorting';
import { topics as stream } from './packs/stream';
import { topics as strings } from './packs/strings';
import { topics as web } from './packs/web';

/**
 * The site is split into areas. Each has its own list of topics in the
 * sidebar, under the group headings given here, in this order.
 */
export const areas = [
  {
    id: 'crypto',
    name: 'Cryptography',
    blurb: 'Ciphers old and new: how a message is locked, how it is opened, and how the lock gets picked.',
    groups: [
      'Monoalphabetic substitution',
      'Polyalphabetic substitution',
      'Transposition',
      'Rotor machines',
      'Stream ciphers',
      'Block ciphers',
      'Public-key cryptography',
      'Number theory',
      'Secret sharing',
      'Hashes and integrity',
      'Breaking ciphers',
    ],
  },
  {
    id: 'security',
    name: 'Security',
    blurb: 'How real systems are attacked and defended: passwords, web pages, memory, networks and the channels between them.',
    groups: [
      'Passwords',
      'Authentication',
      'Web attacks',
      'Memory safety',
      'Networks',
      'Secure channels',
      'Encoding and hiding',
      'Error detection',
    ],
  },
  {
    id: 'structures',
    name: 'Data structures',
    blurb: 'The shapes data is kept in, and what each shape makes fast: give one a list of operations and watch it change.',
    groups: ['Linear', 'Hashing and sets', 'Trees', 'Balanced trees', 'Range queries'],
  },
  {
    id: 'algorithms',
    name: 'Algorithms',
    blurb: 'Step-by-step recipes for searching, sorting, finding routes and solving puzzles, with the code beside every step.',
    groups: [
      'Searching',
      'Sorting',
      'Arrays',
      'Graphs',
      'Shortest paths',
      'Spanning trees',
      'Grids and mazes',
      'Recursion and backtracking',
      'Dynamic programming',
      'Strings',
      'Greedy',
      'Numbers',
      'Geometry',
    ],
  },
] as const;

export type Area = (typeof areas)[number];
export type AreaId = Area['id'];

export interface Topic extends PackTopic {
  area: AreaId;
}

const inArea = (area: AreaId, list: PackTopic[]): Topic[] => list.map((topic) => ({ ...topic, area }));

/** Where the five original data structures sit in the sidebar. */
const structureGroup: Record<string, string> = {
  stack: 'Linear',
  queue: 'Linear',
  'linked-list': 'Linear',
  'binary-search-tree': 'Trees',
  'min-heap': 'Trees',
};

const everything: Topic[] = [
  /* ---------- Cryptography ---------- */
  ...ciphers.map((cipher): Topic => ({
    id: cipher.id,
    name: cipher.name,
    group: cipher.group,
    summary: cipher.summary,
    keywords: cipher.aka,
    area: 'crypto',
    render: () => <CipherPage cipher={cipher} />,
  })),
  ...labs.map((lab): Topic => ({
    id: lab.id,
    name: lab.name,
    group: lab.group,
    summary: lab.summary,
    area: 'crypto',
    render: () => <lab.component />,
  })),
  ...inArea('crypto', [...classical, ...stream, ...block, ...publickey, ...integrity]),

  /* ---------- Security ---------- */
  ...inArea('security', [...passwords, ...auth, ...web, ...network, ...channels, ...encoding]),

  /* ---------- Data structures ---------- */
  ...structures.map((structure): Topic => ({
    id: structure.id,
    name: structure.name,
    group: structureGroup[structure.id] ?? 'Linear',
    summary: structure.summary,
    area: 'structures',
    render: () => <StructurePage structure={structure} group={structureGroup[structure.id]} />,
  })),
  ...inArea('structures', [...linear, ...hashing, ...range, ...balanced]),

  /* ---------- Algorithms ---------- */
  ...algorithms.map((algorithm): Topic => ({
    id: algorithm.id,
    name: algorithm.name,
    group: algorithm.group,
    summary: algorithm.summary,
    area: 'algorithms',
    render: () => <AlgorithmPage algorithm={algorithm} />,
  })),
  ...traversals.map((traversal): Topic => ({
    id: traversal.id,
    name: traversal.name,
    group: 'Graphs',
    summary: traversal.summary,
    area: 'algorithms',
    render: () => <GraphPage traversal={traversal} />,
  })),
  ...inArea('algorithms', [...sorting, ...arrays, ...graphs, ...grid, ...backtracking, ...dp, ...strings, ...greedy, ...numbers]),
];

/** Where a topic's group comes in its area's list. Groups that are not listed go last. */
function groupRank(topic: Topic): number {
  const groups: readonly string[] = areas.find((area) => area.id === topic.area)!.groups;
  const rank = groups.indexOf(topic.group);
  return rank === -1 ? groups.length : rank;
}

/**
 * Every topic, area by area and group by group. Inside a group the topics
 * keep the order they were listed in above (sort is stable).
 */
export const topics: Topic[] = areas.flatMap((area) =>
  everything.filter((topic) => topic.area === area.id).sort((a, b) => groupRank(a) - groupRank(b)),
);

export const findTopic = (id: string) => topics.find((topic) => topic.id === id);
export const findArea = (id: string) => areas.find((area) => area.id === id);

/** The topics of one area, grouped under their headings. */
export function sectionsFor(area: AreaId): { title: string; items: Topic[] }[] {
  const list = topics.filter((topic) => topic.area === area);
  return [...new Set(list.map((topic) => topic.group))].map((group) => ({
    title: group,
    items: list.filter((topic) => topic.group === group),
  }));
}

/** The topic before and after this one in its area, for the links at the foot of a page. */
export function neighbours(topic: Topic): { previous?: Topic; next?: Topic } {
  const list = topics.filter((other) => other.area === topic.area);
  const at = list.indexOf(topic);
  return { previous: list[at - 1], next: list[at + 1] };
}
