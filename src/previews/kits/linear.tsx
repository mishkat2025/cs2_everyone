// The previews for the linear structures: the dynamic array, the doubly linked list, the deque, the circular
// queue, the LRU cache and the skip list. Each one carries out a short list of operations with the structure's
// own steps (the same function its page plays, from src/packs/linear/logic) and draws every step small.

import type { CellState, Op } from '../../structures/types';
import { RING_SLOTS, runCircularQueue, type RingState } from '../../packs/linear/logic/circularQueue';
import { emptyDeque, runDeque, type DequeState } from '../../packs/linear/logic/deque';
import { emptyList, runDll, type DllNode, type DllState } from '../../packs/linear/logic/dll';
import { emptyArray, runDynamicArray, type ArrayState, type Slot } from '../../packs/linear/logic/dynamicArray';
import { emptyLru, runLru, type LruState } from '../../packs/linear/logic/lru';
import { SKIP_LEVELS, runSkipList, type SkipRef, type SkipState, type Tower } from '../../packs/linear/logic/skipList';
import { MAX_FRAMES, sample, type PreviewKit } from '../index';
import { Box, Canvas, Label, Line, slots, type Tone } from '../parts';

export const ids = ['dynamic-array', 'doubly-linked-list', 'deque', 'circular-queue', 'lru-cache', 'skip-list'];

const op = (name: string, value?: number, value2?: number): Op => ({ name, value, value2 });

/** The operations each preview carries out. Single digits, so a value fits in a small box. */
export const OPS = {
  // The array starts with two slots, so the third append finds it full: a new array twice the size is set
  // aside, the two values are copied across, and only then is the third one written.
  array: [op('append', 3), op('append', 7), op('append', 5)],
  // One node, then one at each end of it: every pointer is set in a step of its own.
  dll: [op('addLast', 3), op('addFirst', 5), op('addLast', 7)],
  // Values join at both ends (the one pushed at the front wraps round to the last slot), and one leaves at the back.
  deque: [op('pushBack', 5), op('pushBack', 7), op('pushFront', 3), op('popBack')],
  // Two join and the older one leaves: rear and front both move on round the ring.
  ring: [op('enqueue', 3), op('enqueue', 7), op('dequeue')],
  // 1 and 2 go in, then 1 is used, so when 3 arrives it is 2 (not 1) that is thrown out.
  lru: [op('put', 1, 10), op('put', 2, 20), op('get', 1), op('put', 3, 30)],
  // Five values are added (the coin gives 3 and 7 tall towers), then 9 is searched for: the walk runs along
  // the tall towers and only drops to the bottom level at the end.
  skip: [op('insert', 3), op('insert', 7), op('insert', 5), op('insert', 9), op('insert', 1), op('search', 9)],
};

/** Two places make the cache full after two puts, so the third key shows who is thrown out. The page uses four. */
export const LRU_PLACES = 2;

interface ArrayFrame {
  kind: 'array';
  /** The first, small array: in use before the resize, left behind during it. */
  upper?: { slots: Slot[]; freed: boolean };
  /** The array twice the size, from the moment it is set aside. */
  lower?: Slot[];
  /** The largest capacity of the run, so a slot is the same width in every frame. */
  room: number;
}
interface DllFrame {
  kind: 'dll';
  /** In the order they are drawn, left to right. */
  nodes: DllNode[];
  head: number | null;
  tail: number | null;
  room: number;
}
interface DequeFrame {
  kind: 'deque';
  slots: DequeState['slots'];
  front: number;
  back: number;
}
interface RingFrame {
  kind: 'ring';
  slots: RingState['slots'];
  front: number;
  rear: number;
}
/** Only what the picture draws of a node, so two steps that draw alike count as one frame. */
interface LruCard {
  id: number;
  key: number;
  state: CellState;
  slot: number;
}
interface LruFrame {
  kind: 'lru';
  capacity: number;
  /** The nodes in the list. Slot 1 is the most recently used. */
  order: LruCard[];
  /** A node outside the list: just made, being moved to the front, or thrown out. */
  out?: LruCard;
}
interface SkipFrame {
  kind: 'skip';
  towers: Tower[];
  links: SkipState['links'];
  cur?: SkipState['cur'];
  trail: SkipState['trail'];
  columns: number;
}

export type LinearFrame = ArrayFrame | DllFrame | DequeFrame | RingFrame | LruFrame | SkipFrame;

function arrayFrames(): ArrayFrame[] {
  const steps = runDynamicArray(OPS.array);
  const room = Math.max(...steps.map((step) => step.state.slots.length));
  // Once the bigger array has been set aside it is drawn on the lower row, and it stays there.
  let grown = false;
  const frameOf = (state: ArrayState): ArrayFrame => {
    if (state.old) {
      grown = true;
      return { kind: 'array', upper: state.old, lower: state.slots, room };
    }
    return grown ? { kind: 'array', lower: state.slots, room } : { kind: 'array', upper: { slots: state.slots, freed: false }, room };
  };
  return [frameOf(emptyArray), ...steps.map((step) => frameOf(step.state))];
}

function dllFrames(): DllFrame[] {
  const steps = runDll(OPS.dll);
  const room = steps[steps.length - 1].state.columns;
  const frameOf = (state: DllState): DllFrame => ({ kind: 'dll', nodes: state.nodes, head: state.head, tail: state.tail, room });
  return [frameOf(emptyList), ...steps.map((step) => frameOf(step.state))];
}

function dequeFrames(): DequeFrame[] {
  const frameOf = (state: DequeState): DequeFrame => ({ kind: 'deque', slots: state.slots, front: state.front, back: state.back });
  return [frameOf(emptyDeque), ...runDeque(OPS.deque).map((step) => frameOf(step.state))];
}

function ringFrames(): RingFrame[] {
  // The first step only tests for room, so it already shows the empty ring.
  return runCircularQueue(OPS.ring).map((step): RingFrame => ({ kind: 'ring', slots: step.state.slots, front: step.state.front, rear: step.state.rear }));
}

function lruFrames(): LruFrame[] {
  const steps = runLru(OPS.lru, LRU_PLACES);
  const card = ({ id, key, state, slot }: LruCard): LruCard => ({ id, key, state, slot });
  const frameOf = (state: Pick<LruState, 'capacity' | 'order' | 'out'>): LruFrame => ({
    kind: 'lru',
    capacity: state.capacity,
    order: state.order.map(card),
    ...(state.out ? { out: card(state.out) } : {}),
  });
  return [frameOf({ capacity: steps[0].state.capacity, order: emptyLru.order }), ...steps.map((step) => frameOf(step.state))];
}

function skipFrames(): SkipFrame[] {
  // Only the search is shown. Its first step has the finished list with the walk standing at the top of head.
  const search = OPS.skip.length - 1;
  return runSkipList(OPS.skip)
    .filter((step) => step.op === search)
    .map((step): SkipFrame => ({ kind: 'skip', towers: step.state.towers, links: step.state.links, cur: step.state.cur, trail: step.state.trail, columns: step.state.columns }));
}

/**
 * Drops a frame that would draw exactly like the one before it. Some steps only test something (is the ring
 * full?) and change nothing the small picture shows, so the preview would seem to stall on them.
 */
function distinct<T>(items: T[]): T[] {
  return items.filter((item, i) => i === 0 || JSON.stringify(item) !== JSON.stringify(items[i - 1]));
}

/**
 * Like sample, but the frames `keep` picks are never cut. The LRU run is longer than a preview, and the one
 * frame that shows which key is thrown out is the point of it, so it must not fall between two picks.
 */
function sampleKeeping<T>(items: T[], keep: (item: T) => boolean): T[] {
  if (items.length <= MAX_FRAMES) return items;
  const kept = items.map((item, i) => (keep(item) ? i : -1)).filter((i) => i >= 0);
  const others = sample(
    items.map((_, i) => i).filter((i) => !kept.includes(i)),
    MAX_FRAMES - kept.length,
  );
  return [...others, ...kept].sort((a, b) => a - b).map((i) => items[i]);
}

function frames(id: string): LinearFrame[] | undefined {
  if (id === 'dynamic-array') return sample<LinearFrame>(distinct(arrayFrames()));
  if (id === 'doubly-linked-list') return sample<LinearFrame>(distinct(dllFrames()));
  if (id === 'deque') return sample<LinearFrame>(distinct(dequeFrames()));
  if (id === 'circular-queue') return sample<LinearFrame>(distinct(ringFrames()));
  if (id === 'lru-cache') return sampleKeeping<LinearFrame>(distinct(lruFrames()), (frame) => frame.kind === 'lru' && frame.out?.state === 'removed');
  if (id === 'skip-list') return sample<LinearFrame>(distinct(skipFrames()));
  return undefined;
}

/** The colours the full simulations give a value: looked at, just added, just removed, found. */
const tone: Record<CellState, Tone> = {
  idle: 'idle',
  active: 'look',
  new: 'done',
  removed: 'move',
  found: 'done',
};

/** The colours the full simulations give a pointer: followed by the walk, just set, about to go. */
const linkTone: Record<DllNode['nextTone'], Tone> = {
  idle: 'idle',
  walked: 'look',
  written: 'done',
  removed: 'move',
};

/** A small array on top and, once it is full, one twice the size under it that the values are copied into. */
function ArrayPicture({ frame }: { frame: ArrayFrame }) {
  const row = slots(frame.room, 2);
  const height = 14;
  const draw = (cells: Slot[], y: number, name: string, opacity: number) => [
    ...cells.map((_, i) => <Box key={`${name}slot${i}`} x={row.x(i)} y={y} w={row.width} h={height} tone="faint" opacity={opacity} />),
    ...cells.map((cell, i) => cell && <Box key={`${name}value${i}`} x={row.x(i)} y={y} w={row.width} h={height} tone={tone[cell.state]} text={cell.value} opacity={opacity} />),
  ];
  return (
    <Canvas>
      {frame.upper && draw(frame.upper.slots, 8, 'upper', frame.upper.freed ? 0.45 : 1)}
      {frame.lower && draw(frame.lower, 34, 'lower', 1)}
    </Canvas>
  );
}

/** Nodes with two links between neighbours: next on top, prev under it. "h" is over the head, "t" under the tail. */
function DllPicture({ frame }: { frame: DllFrame }) {
  const row = slots(Math.max(frame.room, 1), 10);
  const height = 14;
  // A node nothing points at yet (or any more) hangs a little lower than the list.
  const at = new Map(frame.nodes.map((node, place) => [node.id, { x: row.x(place), y: node.loose ? 28 : 20 }]));
  return (
    <Canvas>
      {frame.nodes.map((node) => {
        const from = at.get(node.id)!;
        const next = node.next === null ? undefined : at.get(node.next);
        const prev = node.prev === null ? undefined : at.get(node.prev);
        return (
          <g key={`links${node.id}`}>
            {next && <Line from={[from.x + row.width, from.y + 4]} to={[next.x, next.y + 4]} tone={linkTone[node.nextTone]} />}
            {prev && <Line from={[from.x, from.y + 10]} to={[prev.x + row.width, prev.y + 10]} tone={linkTone[node.prevTone]} />}
          </g>
        );
      })}
      {/* Always in the same order, so a node keeps its box and slides when one is added in front of it. */}
      {[...frame.nodes]
        .sort((a, b) => a.id - b.id)
        .map((node) => (
          <Box key={node.id} w={row.width} h={height} tone={tone[node.state]} text={node.value} slide={at.get(node.id)!} opacity={node.state === 'removed' ? 0.7 : 1} />
        ))}
      {frame.head !== null && at.has(frame.head) && (
        <g key="head" className="preview-move" style={{ transform: `translate(${at.get(frame.head)!.x + row.width / 2}px, ${at.get(frame.head)!.y - 4}px)` }}>
          <Label x={0} y={0} text="h" tone="accent" size={8} />
        </g>
      )}
      {frame.tail !== null && at.has(frame.tail) && (
        <g key="tail" className="preview-move" style={{ transform: `translate(${at.get(frame.tail)!.x + row.width / 2}px, ${at.get(frame.tail)!.y + height + 8}px)` }}>
          <Label x={0} y={0} text="t" tone="idle" size={8} />
        </g>
      )}
    </Canvas>
  );
}

/** The deque's array. "f" is over the front slot and "b" under the back one; both can move either way and wrap. */
function DequePicture({ frame }: { frame: DequeFrame }) {
  const row = slots(frame.slots.length, 1);
  const middle = (slot: number) => row.x(slot) + row.width / 2;
  return (
    <Canvas>
      {frame.slots.map((_, slot) => (
        <Box key={`slot${slot}`} x={row.x(slot)} y={21} w={row.width} h={14} tone="faint" />
      ))}
      {frame.slots.map(
        (cell, slot) =>
          cell && (
            <Box
              key={cell.id}
              w={row.width}
              h={14}
              tone={tone[cell.state]}
              text={cell.value}
              size={7}
              slide={{ x: row.x(slot), y: 21 }}
              opacity={cell.state === 'removed' ? 0.5 : 1}
            />
          ),
      )}
      <g key="front" className="preview-move" style={{ transform: `translate(${middle(frame.front)}px, 17px)` }}>
        <Label x={0} y={0} text="f" tone="accent" size={8} />
      </g>
      <g key="back" className="preview-move" style={{ transform: `translate(${middle(frame.back)}px, 44px)` }}>
        <Label x={0} y={0} text="b" tone="idle" size={8} />
      </g>
    </Canvas>
  );
}

/** A point on the ring: slot 0 at the top, the others clockwise. `reach` 1 is the ring of slots itself. */
function ringPlace(slot: number, reach: number) {
  const angle = (slot / RING_SLOTS) * 2 * Math.PI - Math.PI / 2;
  // Rounded so the server and the browser write the same numbers.
  const round = (n: number) => Math.round(n * 100) / 100;
  return { x: round(40 + 27 * reach * Math.cos(angle)), y: round(28 + 17 * reach * Math.sin(angle)) };
}

/** The slots in a circle. Inside it, "f" stands by the front slot and "r" by the rear one; a value that left is pink and dim. */
function RingPicture({ frame }: { frame: RingFrame }) {
  const width = 11;
  const height = 10;
  const corner = (slot: number) => {
    const middle = ringPlace(slot, 1);
    return { x: middle.x - width / 2, y: middle.y - height / 2 };
  };
  // Close enough to the middle that a letter by slot 1 or 7 does not touch that slot's box.
  const inside = (slot: number) => ringPlace(slot, 0.4);
  return (
    <Canvas>
      {frame.slots.map((_, slot) => (
        <Box key={`slot${slot}`} x={corner(slot).x} y={corner(slot).y} w={width} h={height} tone="faint" />
      ))}
      {frame.slots.map(
        (cell, slot) =>
          cell && (
            <Box
              key={cell.id}
              x={corner(slot).x}
              y={corner(slot).y}
              w={width}
              h={height}
              tone={tone[cell.state]}
              text={cell.value}
              size={7}
              opacity={cell.state === 'removed' ? 0.5 : 1}
            />
          ),
      )}
      {/* The two letters stand side by side, so both can be read when front = rear (the empty queue). */}
      <g key="front" className="preview-move" style={{ transform: `translate(${inside(frame.front).x - 3}px, ${inside(frame.front).y + 2.5}px)` }}>
        <Label x={0} y={0} text="f" tone="accent" size={7} />
      </g>
      <g key="rear" className="preview-move" style={{ transform: `translate(${inside(frame.rear).x + 3}px, ${inside(frame.rear).y + 2.5}px)` }}>
        <Label x={0} y={0} text="r" tone="idle" size={7} />
      </g>
    </Canvas>
  );
}

/**
 * The cache's places on top, most recently used on the left, each node showing its key. A node outside the
 * list is on the row under it: a new one or one being moved waits under the first place, one thrown out is pink.
 */
function LruPicture({ frame }: { frame: LruFrame }) {
  const row = slots(frame.capacity, 6, 16, 64);
  const height = 14;
  const top = 9;
  const under = 33;
  const column = (slot: number) => row.x(Math.min(Math.max(Math.ceil(slot), 1), frame.capacity) - 1);
  const nodes = [
    ...frame.order.map((node) => ({ node, x: column(node.slot), y: top })),
    ...(frame.out ? [{ node: frame.out, x: column(frame.out.slot), y: under }] : []),
  ].sort((a, b) => a.node.id - b.node.id);
  return (
    <Canvas>
      {Array.from({ length: frame.capacity }, (_, place) => (
        <Box key={`place${place}`} x={row.x(place)} y={top} w={row.width} h={height} tone="faint" />
      ))}
      {nodes.map(({ node, x, y }) => (
        <Box key={node.id} w={row.width} h={height} tone={tone[node.state]} text={node.key} slide={{ x, y }} opacity={node.state === 'removed' ? 0.6 : 1} />
      ))}
    </Canvas>
  );
}

/**
 * Head and the towers in value order, one cell per level, joined level by level. The cells the search has
 * passed through are yellow (the one it stands on brightest), and the value it finds turns green.
 */
function SkipPicture({ frame }: { frame: SkipFrame }) {
  const row = slots(frame.columns + 1, 4);
  const height = 9;
  const top = (level: number) => 39 - level * (height + 1);
  const columnOf = new Map<SkipRef, number>([['head', 0]]);
  frame.towers.forEach((tower, place) => columnOf.set(tower.id, place + 1));
  const name = (cell: { at: SkipRef; level: number }) => `${cell.at}:${cell.level}`;
  const passed = new Set(frame.trail.map(name));
  const here = frame.cur && name(frame.cur);
  const cell = (at: SkipRef, level: number, state: CellState, text?: number) => {
    const spot = name({ at, level });
    const lit = passed.has(spot) || spot === here;
    const settled = level === 0 && state !== 'idle' && state !== 'active';
    return (
      <Box
        key={spot}
        x={row.x(columnOf.get(at)!)}
        y={top(level)}
        w={row.width}
        h={height}
        tone={settled ? tone[state] : lit ? 'look' : 'idle'}
        text={text}
        size={7}
        opacity={settled || spot === here || !lit ? 1 : 0.6}
      />
    );
  };
  return (
    <Canvas>
      {frame.links.map((link) => {
        const from = columnOf.get(link.from);
        const to = link.to === null ? undefined : columnOf.get(link.to);
        if (from === undefined || to === undefined) return null;
        const y = top(link.level) + height / 2;
        return <Line key={`link${link.from}:${link.level}`} from={[row.x(from) + row.width, y]} to={[row.x(to), y]} tone={linkTone[link.tone]} />;
      })}
      {Array.from({ length: SKIP_LEVELS }, (_, level) => cell('head', level, 'idle'))}
      {frame.towers.flatMap((tower) => Array.from({ length: tower.height }, (_, level) => cell(tower.id, level, tower.state, level === 0 ? tower.value : undefined)))}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as LinearFrame;
  if (one.kind === 'array') return <ArrayPicture frame={one} />;
  if (one.kind === 'dll') return <DllPicture frame={one} />;
  if (one.kind === 'deque') return <DequePicture frame={one} />;
  if (one.kind === 'ring') return <RingPicture frame={one} />;
  if (one.kind === 'lru') return <LruPicture frame={one} />;
  return <SkipPicture frame={one} />;
}

export const kit: PreviewKit = { frames, Picture };
