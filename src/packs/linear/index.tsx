// The linear data structures this pack adds: one entry per page.

import { StructurePage } from '../../structures/StructurePage';
import type { Structure } from '../../structures/types';
import type { PackTopic } from '../../topic';
import { linearTraces } from './trace';
import { circularQueue } from './circularQueue';
import { deque } from './deque';
import { doublyLinkedList } from './doublyLinkedList';
import { dynamicArray } from './dynamicArray';
import { lruCache } from './lruCache';
import { skipList } from './skipList';

/** The structures themselves, for the tests. */
export const structures: Structure[] = [dynamicArray, doublyLinkedList, deque, circularQueue, lruCache, skipList];

const keywords: Record<string, string> = {
  'dynamic-array': 'vector arraylist list resize grow double capacity amortised amortized append',
  'doubly-linked-list': 'linked list prev next head tail pointer node two-way',
  deque: 'double-ended queue arraydeque circular array front back push pop both ends',
  'circular-queue': 'ring buffer circular buffer fifo wrap around modulo front rear full empty',
  'lru-cache': 'least recently used cache eviction hash map linked list get put sentinel',
  'skip-list': 'skiplist express lane levels coin flip randomised randomized sorted linked list pugh',
};

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = structures.map((structure) => ({
  id: structure.id,
  name: structure.name,
  group: 'Linear',
  summary: structure.summary,
  keywords: keywords[structure.id],
  render: () => <StructurePage structure={structure} group="Linear" makeTrace={linearTraces[structure.id]} />,
}));
