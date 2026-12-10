// The greedy pack: algorithms that build an answer one locally best choice
// at a time (Huffman coding, activity selection, the fractional knapsack,
// job scheduling with deadlines), and two geometry topics (the convex hull
// by Graham scan, and the closest pair of points).

import type { PackTopic } from '../../topic';
import { ACTIVITY_SUMMARY, ActivityPage } from './ActivityPage';
import { CLOSEST_SUMMARY, ClosestPage } from './ClosestPage';
import { FRACTIONAL_SUMMARY, FractionalPage } from './FractionalPage';
import { JOBS_SUMMARY, JobsPage } from './JobsPage';
import { HUFFMAN_SUMMARY, HuffmanPage } from './HuffmanPage';
import { HULL_SUMMARY, HullPage } from './HullPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'huffman-coding',
    name: 'Huffman coding',
    group: 'Greedy',
    summary: HUFFMAN_SUMMARY,
    keywords: 'compression prefix code priority queue tree bits entropy variable length code zip',
    render: () => <HuffmanPage />,
  },
  {
    id: 'activity-selection',
    name: 'Activity selection',
    group: 'Greedy',
    summary: ACTIVITY_SUMMARY,
    keywords: 'interval scheduling earliest finish time non-overlapping meetings room booking timeline',
    render: () => <ActivityPage />,
  },
  {
    id: 'fractional-knapsack',
    name: 'Fractional knapsack',
    group: 'Greedy',
    summary: FRACTIONAL_SUMMARY,
    keywords: 'continuous knapsack value per weight ratio bag cut split item greedy 0/1 knapsack',
    render: () => <FractionalPage />,
  },
  {
    id: 'job-scheduling',
    name: 'Job scheduling with deadlines',
    group: 'Greedy',
    summary: JOBS_SUMMARY,
    keywords: 'job sequencing deadline profit time slot latest free slot greedy',
    render: () => <JobsPage />,
  },
  {
    id: 'convex-hull',
    name: 'Convex hull',
    group: 'Geometry',
    summary: HULL_SUMMARY,
    keywords: 'graham scan cross product left turn polygon outline rubber band stack points plane',
    render: () => <HullPage />,
  },
  {
    id: 'closest-pair',
    name: 'Closest pair of points',
    group: 'Geometry',
    summary: CLOSEST_SUMMARY,
    keywords: 'divide and conquer strip nearest points distance brute force plane split recursion',
    render: () => <ClosestPage />,
  },
];
