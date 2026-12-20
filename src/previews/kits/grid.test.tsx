import { describe, expect, it } from 'vitest';
import { renderToString } from 'react-dom/server';
import { runAStar } from '../../packs/grid/astar';
import { parsePicture, runFlood } from '../../packs/grid/floodFill';
import { WALL, parseMap } from '../../packs/grid/grid';
import { ROCK, ROUTE, UNCARVED, runMaze } from '../../packs/grid/maze';
import { FRONTIER, PATH, UNSEEN, runSearch } from '../../packs/grid/pathfinding';
import { MAX_FRAMES } from '../index';
import { ASTAR_GUESS, ASTAR_MAP, FLOOD_ORDER, FLOOD_PAINT, FLOOD_PICTURE, FLOOD_START, MAZE, SEARCH_KIND, SEARCH_MAP, ids, kit, type GridFrame } from './grid';

const framesOf = <K extends GridFrame['kind']>(id: string, kind: K) => {
  const frames = kit.frames(id) as GridFrame[];
  for (const frame of frames) expect(frame.kind).toBe(kind);
  return frames as Extract<GridFrame, { kind: K }>[];
};
/** The squares that carry a given mark. */
const marked = (marks: number[], mark: number) => marks.flatMap((m, square) => (m === mark ? [square] : []));
const sorted = (cells: number[]) => [...cells].sort((a, b) => a - b);

describe('the grid kit', () => {
  it('draws the four grid topics and nothing else', () => {
    expect(ids).toEqual(['grid-pathfinding', 'a-star', 'flood-fill', 'maze-generation']);
    expect(kit.frames('no-such-topic')).toBeUndefined();
  });

  it.each(ids)('%s: a short run that draws without an error, with very little text', (id) => {
    const frames = kit.frames(id)!;
    expect(frames.length).toBeGreaterThanOrEqual(3);
    expect(frames.length).toBeLessThanOrEqual(MAX_FRAMES);
    for (const frame of frames) {
      const html = renderToString(<kit.Picture frame={frame} />);
      expect(html).toContain('<svg');
      expect(html).not.toMatch(/NaN|undefined|Infinity/);
      const text = html.replace(/<[^>]*>/g, '');
      expect(text.length).toBeLessThanOrEqual(16);
    }
  });

  it.each(ids)('%s: every square stays inside the picture\'s padding', (id) => {
    for (const frame of kit.frames(id)!) {
      const html = renderToString(<kit.Picture frame={frame} />);
      const rects = [...html.matchAll(/<rect x="([\d.]+)" y="([\d.]+)" width="([\d.]+)" height="([\d.]+)"/g)].map((m) => m.slice(1).map(Number));
      expect(rects.length).toBeGreaterThan(0);
      for (const [x, y, w, h] of rects) {
        expect(x).toBeGreaterThanOrEqual(6);
        expect(y).toBeGreaterThanOrEqual(6);
        expect(x + w).toBeLessThanOrEqual(74);
        expect(y + h).toBeLessThanOrEqual(50);
      }
    }
  });
});

describe('the pictures come from the topics\' own steps', () => {
  it('grid-pathfinding: starts with only the start waiting, and ends on the search\'s own path', () => {
    const frames = framesOf('grid-pathfinding', 'search');
    const answer = runSearch(SEARCH_MAP, SEARCH_KIND);
    expect(answer.path.length).toBeGreaterThan(2);
    const first = frames[0];
    expect(marked(first.marks, FRONTIER)).toEqual([SEARCH_MAP.start]);
    expect(marked(first.marks, PATH)).toEqual([]);
    const last = frames[frames.length - 1];
    expect(marked(last.marks, PATH)).toEqual(sorted(answer.path));
    // The path runs from the start to the goal and never crosses a wall.
    expect(answer.path[0]).toBe(last.start);
    expect(answer.path[answer.path.length - 1]).toBe(last.goal);
    expect(last.walls).toEqual(SEARCH_MAP.terrain.map((terrain) => terrain === WALL));
    for (const square of marked(last.marks, PATH)) expect(last.walls[square]).toBe(false);
    // The search only ever grows: a square that has been seen is never unseen again.
    for (let i = 1; i < frames.length; i++) {
      expect(marked(frames[i].marks, UNSEEN).length).toBeLessThanOrEqual(marked(frames[i - 1].marks, UNSEEN).length);
    }
    // No wall is ever marked.
    for (const frame of frames) frame.walls.forEach((wall, square) => wall && expect(frame.marks[square]).toBe(UNSEEN));
  });

  it('a-star: starts with only the start open, and ends on A*\'s own path and closed list', () => {
    const frames = framesOf('a-star', 'astar');
    const map = parseMap(ASTAR_MAP)!;
    const answer = runAStar(map, ASTAR_GUESS);
    expect(answer.path.length).toBeGreaterThan(2);
    expect(frames[0].open).toEqual([map.start]);
    expect(frames[0].closed).toEqual([]);
    expect(frames[0].path).toEqual([]);
    const last = frames[frames.length - 1];
    expect(last.path).toEqual(answer.path);
    expect(last.closed).toEqual(answer.order);
    expect(last.current).toBe(map.goal);
    expect(last.walls).toEqual(map.terrain.map((terrain) => terrain === WALL));
    // Only the last frame has a path, and the closed list only grows.
    frames.slice(0, -1).forEach((frame) => expect(frame.path).toEqual([]));
    for (let i = 1; i < frames.length; i++) expect(frames[i].closed.length).toBeGreaterThanOrEqual(frames[i - 1].closed.length);
    // A square is never both waiting and closed, and never a wall.
    for (const frame of frames) {
      for (const square of frame.open) expect(frame.closed).not.toContain(square);
      for (const square of [...frame.open, ...frame.closed]) expect(frame.walls[square]).toBe(false);
    }
  });

  it('flood-fill: starts with the picture as drawn, and ends with the fill\'s own result', () => {
    const frames = framesOf('flood-fill', 'flood');
    const picture = parsePicture(FLOOD_PICTURE)!;
    const answer = runFlood(picture, FLOOD_START, FLOOD_PAINT, FLOOD_ORDER);
    expect(answer.error).toBeUndefined();
    expect(frames[0].pixels).toEqual(picture.pixels);
    const last = frames[frames.length - 1];
    expect(last.pixels).toEqual(answer.result);
    // The finished picture has no square marked as being worked on; the frames before it show the fill's own steps.
    expect(last.current).toBe(-1);
    expect(last.painted).toEqual([]);
    const taken = answer.steps.map((step) => step.current);
    for (const frame of frames.slice(1, -1)) expect(taken).toContain(frame.current);
    // The paint filled the inside of the box, 15 squares, and nothing else changed.
    const painted = marked(last.pixels, FLOOD_PAINT);
    expect(painted).toHaveLength(answer.steps[answer.steps.length - 1].count);
    expect(painted).toHaveLength(15);
    expect(painted).toContain(FLOOD_START);
    last.pixels.forEach((paint, square) => paint !== FLOOD_PAINT && expect(paint).toBe(picture.pixels[square]));
    // Paint is never taken away.
    for (let i = 1; i < frames.length; i++) {
      for (const square of marked(frames[i - 1].pixels, FLOOD_PAINT)) expect(frames[i].pixels[square]).toBe(FLOOD_PAINT);
    }
  });

  it('maze-generation: starts as solid rock, and ends with the maze\'s own passages and route', () => {
    const frames = framesOf('maze-generation', 'maze');
    const answer = runMaze(MAZE.w, MAZE.h, MAZE.method, MAZE.seed);
    expect(answer.error).toBeUndefined();
    const first = frames[0];
    expect(first.marks).toHaveLength(answer.cols * answer.rows);
    // Nothing is carved yet: every square is a wall or a cell the carving has not reached.
    expect(first.marks.every((mark) => mark === ROCK || mark === UNCARVED)).toBe(true);
    const last = frames[frames.length - 1];
    expect(marked(last.marks, ROUTE)).toEqual(sorted(answer.route));
    // The squares still rock at the end are exactly the finished maze's walls.
    expect(last.marks.map((mark) => mark !== ROCK)).toEqual(answer.open);
    // Twelve cells, eleven walls knocked down: a perfect maze.
    expect(answer.open.filter(Boolean)).toHaveLength(MAZE.w * MAZE.h * 2 - 1);
    // Rock that has been knocked down never comes back.
    for (let i = 1; i < frames.length; i++) {
      expect(marked(frames[i].marks, ROCK).length).toBeLessThanOrEqual(marked(frames[i - 1].marks, ROCK).length);
    }
  });
});
