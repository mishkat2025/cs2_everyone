// The graph pack: shortest paths (Dijkstra, Bellman-Ford, Floyd-Warshall),
// minimum spanning trees (Prim, Kruskal), and two ways to make sense of a
// directed graph (topological sort, strongly connected components). They
// all share one weighted graph picture and one page frame.

import type { PackTopic } from '../../topic';
import { BELLMAN_FORD_SUMMARY, BellmanFordPage } from './BellmanFordPage';
import { DIJKSTRA_SUMMARY, DijkstraPage } from './DijkstraPage';
import { FLOYD_SUMMARY, FloydWarshallPage } from './FloydWarshallPage';
import { KRUSKAL_SUMMARY, KruskalPage } from './KruskalPage';
import { PRIM_SUMMARY, PrimPage } from './PrimPage';
import { SCC_SUMMARY, SccPage } from './SccPage';
import { TOPO_SUMMARY, TopoSortPage } from './TopoSortPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'dijkstra',
    name: "Dijkstra's algorithm",
    group: 'Shortest paths',
    summary: DIJKSTRA_SUMMARY,
    keywords: 'shortest path distance priority queue relax relaxation weighted graph route map greedy',
    render: () => <DijkstraPage />,
  },
  {
    id: 'bellman-ford',
    name: 'Bellman-Ford',
    group: 'Shortest paths',
    summary: BELLMAN_FORD_SUMMARY,
    keywords: 'shortest path negative weights negative cycle relax passes distance table',
    render: () => <BellmanFordPage />,
  },
  {
    id: 'floyd-warshall',
    name: 'Floyd-Warshall',
    group: 'Shortest paths',
    summary: FLOYD_SUMMARY,
    keywords: 'all pairs shortest paths distance matrix table dynamic programming intermediate node',
    render: () => <FloydWarshallPage />,
  },
  {
    id: 'prim',
    name: "Prim's algorithm",
    group: 'Spanning trees',
    summary: PRIM_SUMMARY,
    keywords: 'minimum spanning tree mst greedy priority queue cheapest edge jarnik network wiring',
    render: () => <PrimPage />,
  },
  {
    id: 'kruskal',
    name: "Kruskal's algorithm",
    group: 'Spanning trees',
    summary: KRUSKAL_SUMMARY,
    keywords: 'minimum spanning tree mst greedy union find disjoint set sort edges forest',
    render: () => <KruskalPage />,
  },
  {
    id: 'topological-sort',
    name: 'Topological sort',
    group: 'Graphs',
    summary: TOPO_SUMMARY,
    keywords: 'kahn in-degree indegree dependency order dag directed acyclic graph task scheduling prerequisites',
    render: () => <TopoSortPage />,
  },
  {
    id: 'strongly-connected-components',
    name: 'Strongly connected components',
    group: 'Graphs',
    summary: SCC_SUMMARY,
    keywords: 'scc kosaraju tarjan reverse graph transpose depth-first search finish order cycles directed',
    render: () => <SccPage />,
  },
];
