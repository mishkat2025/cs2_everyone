// The trees and range-query structures this pack adds: one entry per page.

import { StructurePage } from '../../structures/StructurePage';
import type { PackTopic } from '../../topic';
import type { Op, Step } from '../../structures/types';
import { traversalTrace, trieTrace } from './trace';
import { FENWICK_SUMMARY, FenwickPage } from './fenwickPage';
import { HEAP_SUMMARY, MaxHeapPage } from './maxHeapPage';
import { SEGMENT_SUMMARY, SegmentTreePage } from './segmentTreePage';
import { SPARSE_SUMMARY, SparseTablePage } from './sparseTablePage';
import { TRAVERSAL_SUMMARY, treeTraversals } from './traversalPage';
import { TRIE_SUMMARY, trie } from './triePage';

/** Each structure's own adapter for the text version of its steps. */
const trieLog = (ops: Op[], steps: Step<unknown>[]) => trieTrace(ops, steps as Parameters<typeof trieTrace>[1]);
const traversalLog = (ops: Op[], steps: Step<unknown>[]) => traversalTrace(ops, steps as Parameters<typeof traversalTrace>[1]);

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'trie',
    name: 'Trie',
    group: 'Trees',
    summary: TRIE_SUMMARY,
    keywords: 'trie prefix tree digital tree autocomplete dictionary word search starts with letters end of word',
    render: () => <StructurePage structure={trie} group="Trees" makeTrace={trieLog} />,
  },
  {
    id: 'tree-traversals',
    name: 'Tree traversals',
    group: 'Trees',
    summary: TRAVERSAL_SUMMARY,
    keywords: 'tree traversal inorder preorder postorder level order breadth first depth first bfs dfs binary tree walk call stack queue',
    render: () => <StructurePage structure={treeTraversals} group="Trees" makeTrace={traversalLog} />,
  },
  {
    id: 'max-heap',
    name: 'Max-heap and heapify',
    group: 'Trees',
    summary: HEAP_SUMMARY,
    keywords: 'max heap heapify build heap floyd sift down sift up priority queue extract max insert binary heap heap sort bottom-up',
    render: () => <MaxHeapPage />,
  },
  {
    id: 'segment-tree',
    name: 'Segment tree',
    group: 'Range queries',
    summary: SEGMENT_SUMMARY,
    keywords: 'segment tree range sum query rsq point update interval tree log n divide halves competitive programming',
    render: () => <SegmentTreePage />,
  },
  {
    id: 'fenwick-tree',
    name: 'Fenwick tree',
    group: 'Range queries',
    summary: FENWICK_SUMMARY,
    keywords: 'fenwick tree binary indexed tree bit prefix sum range sum point update lowest set bit i & -i cumulative frequency',
    render: () => <FenwickPage />,
  },
  {
    id: 'sparse-table',
    name: 'Sparse table',
    group: 'Range queries',
    summary: SPARSE_SUMMARY,
    keywords: 'sparse table range minimum query rmq powers of two overlapping idempotent min max static array o(1) query',
    render: () => <SparseTablePage />,
  },
];
