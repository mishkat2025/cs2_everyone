import { bst } from './bst';
import { linkedList } from './linkedList';
import { minHeap } from './minHeap';
import { queue } from './queue';
import { stack } from './stack';
import type { Structure } from './types';

/** Every data structure, in the order the sidebar lists them. */
export const structures: Structure[] = [stack, queue, linkedList, bst, minHeap];
