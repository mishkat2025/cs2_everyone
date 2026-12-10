// The grid pack: searches on a grid of squares, A* in full detail, the
// paint-bucket flood fill, and carving and solving mazes. All four pages
// draw on one shared grid picture (GridBoard.tsx).

import type { PackTopic } from '../../topic';
import { ASTAR_SUMMARY, AStarPage } from './AStarPage';
import { FLOOD_SUMMARY, FloodFillPage } from './FloodFillPage';
import { MAZE_SUMMARY, MazePage } from './MazePage';
import { PATHFINDING_SUMMARY, PathfindingPage } from './PathfindingPage';

/** The topics this pack adds to the site, in the order the sidebar lists them. */
export const topics: PackTopic[] = [
  {
    id: 'grid-pathfinding',
    name: 'Pathfinding on a grid',
    group: 'Grids and mazes',
    summary: PATHFINDING_SUMMARY,
    keywords: 'bfs dfs breadth-first depth-first dijkstra greedy best-first a star shortest path walls maze route frontier heuristic weighted',
    render: () => <PathfindingPage />,
  },
  {
    id: 'a-star',
    name: 'A* search',
    group: 'Grids and mazes',
    summary: ASTAR_SUMMARY,
    keywords: 'a star astar heuristic manhattan distance open list closed list g h f shortest path dijkstra admissible',
    render: () => <AStarPage />,
  },
  {
    id: 'flood-fill',
    name: 'Flood fill',
    group: 'Grids and mazes',
    summary: FLOOD_SUMMARY,
    keywords: 'paint bucket seed fill connected region queue stack breadth-first depth-first neighbours 4 8 image',
    render: () => <FloodFillPage />,
  },
  {
    id: 'maze-generation',
    name: 'Maze generation',
    group: 'Grids and mazes',
    summary: MAZE_SUMMARY,
    keywords: 'maze recursive backtracker depth-first random walk stack prim randomised perfect maze spanning tree seed solve labyrinth',
    render: () => <MazePage />,
  },
];
