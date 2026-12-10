// The hashing topics: hash tables, a Bloom filter, union-find and a hash set.

import { StructurePage } from '../../structures/StructurePage';
import type { PackTopic } from '../../topic';
import { chaining } from './chainingPage';
import { probing } from './probingPage';
import { BLOOM_SUMMARY, BloomPage } from './BloomPage';
import { unionFind } from './unionFindPage';
import { HASH_SET_SUMMARY, HashSetPage } from './HashSetPage';

const GROUP = 'Hashing and sets';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: chaining.id,
    name: chaining.name,
    group: GROUP,
    summary: chaining.summary,
    keywords: 'hash map hashmap dictionary separate chaining bucket collision linked list load factor rehash resize modulo',
    render: () => <StructurePage structure={chaining} group={GROUP} />,
  },
  {
    id: probing.id,
    name: probing.name,
    group: GROUP,
    summary: probing.summary,
    keywords: 'open addressing linear probing closed hashing tombstone lazy deletion primary clustering probe sequence collision',
    render: () => <StructurePage structure={probing} group={GROUP} />,
  },
  {
    id: 'bloom-filter',
    name: 'Bloom filter',
    group: GROUP,
    summary: BLOOM_SUMMARY,
    keywords: 'bloom filter bit array probabilistic set membership false positive false negative k hash functions fnv murmur',
    render: () => <BloomPage />,
  },
  {
    id: unionFind.id,
    name: unionFind.name,
    group: GROUP,
    summary: unionFind.summary,
    keywords: 'union find disjoint set dsu merge find path compression union by rank forest kruskal connected components inverse ackermann',
    render: () => <StructurePage structure={unionFind} group={GROUP} />,
  },
  {
    id: 'hash-set',
    name: 'Hash set',
    group: GROUP,
    summary: HASH_SET_SUMMARY,
    keywords: 'hash set hashset unordered_set set add contains remove membership duplicates dedupe remove repeats unique distinct',
    render: () => <HashSetPage />,
  },
];
