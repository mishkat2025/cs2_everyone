// The previews for the stack, the queue, the linked list and the min-heap. Each one carries out a short list
// of operations with the structure's own steps (the same `run` its page plays) and draws every step small.

import { linkedList } from '../../structures/linkedList';
import { minHeap } from '../../structures/minHeap';
import { queue } from '../../structures/queue';
import { stack } from '../../structures/stack';
import { parseOps, type Cell, type CellState, type Step, type Structure } from '../../structures/types';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Dot, Label, Line, PAD, WIDTH, slots, type Tone } from '../parts';

export const ids = ['stack', 'queue', 'linked-list', 'min-heap'];

/** The operations each preview carries out. Single digits, so a value fits in a small box. */
export const OPS = {
  // Three go on and two come off: the last one pushed (5) is the first one popped.
  stack: 'push 3, push 7, push 5, pop, pop',
  // Three join and one leaves: the first one in (3) is the first one out, at the other end from where they join.
  queue: 'enqueue 3, enqueue 7, enqueue 5, dequeue',
  // One at the front, one at the end, one more at the front, then the middle one is unlinked.
  list: 'addFirst 7, addLast 3, addFirst 5, remove 7',
  // The smallest value comes last, so it has to climb from the bottom of the tree all the way to the root.
  heap: 'insert 3, insert 5, insert 8, insert 1',
};

/** The stack's array has more slots than a preview has room for. The operations above never use more than three. */
const STACK_SHOWN = 4;

interface StackFrame {
  kind: 'stack';
  /** The lowest slots of the array, bottom first. */
  slots: (Cell | undefined)[];
}
interface QueueFrame {
  kind: 'queue';
  slots: (Cell | undefined)[];
  front: number;
  rear: number;
}
interface ListFrame {
  kind: 'list';
  /** Head first. A node that was just unlinked is still here, marked 'removed'. */
  nodes: Cell[];
  /** The most nodes the list ever has, so a node's width is the same in every frame. */
  room: number;
}
interface HeapFrame {
  kind: 'heap';
  /** The heap's array: the children of index i are at 2i + 1 and 2i + 2. */
  items: Cell[];
}

export type StructuresFrame = StackFrame | QueueFrame | ListFrame | HeapFrame;

/** Carries out the operations with the structure's own steps and returns the picture after each one. */
function play<S>(structure: Structure, text: string): S[] {
  const steps = structure.run(parseOps(text, structure.operations).ops!) as Step<S>[];
  return steps.map((step) => step.state);
}

function stackFrames(): StackFrame[] {
  const states = play<{ slots: (Cell | undefined)[] }>(stack, OPS.stack);
  const frameOf = (slotsNow: (Cell | undefined)[]): StackFrame => ({ kind: 'stack', slots: slotsNow.slice(0, STACK_SHOWN) });
  // The first frame is the same array before anything was pushed.
  return [frameOf(states[0].slots.map(() => undefined)), ...states.map((state) => frameOf(state.slots))];
}

function queueFrames(): QueueFrame[] {
  const states = play<{ slots: (Cell | undefined)[]; front: number; rear: number }>(queue, OPS.queue);
  const frameOf = (state: (typeof states)[number]): QueueFrame => ({ kind: 'queue', slots: state.slots, front: state.front, rear: state.rear });
  // In the first step the value is stored but neither index has moved yet, so emptying its slots gives the start.
  return [frameOf({ ...states[0], slots: states[0].slots.map(() => undefined) }), ...states.map(frameOf)];
}

function listFrames(): ListFrame[] {
  const states = play<{ nodes: Cell[] }>(linkedList, OPS.list);
  const room = Math.max(...states.map((state) => state.nodes.length));
  return [{ kind: 'list', nodes: [], room }, ...states.map((state): ListFrame => ({ kind: 'list', nodes: state.nodes, room }))];
}

function heapFrames(): HeapFrame[] {
  const states = play<{ items: Cell[] }>(minHeap, OPS.heap);
  // No empty first frame here: an empty heap has nothing to draw, and without it the run is ten steps, so
  // cutting it to nine keeps both of the last value's comparisons and both of its swaps.
  return states.map((state): HeapFrame => ({ kind: 'heap', items: state.items }));
}

function frames(id: string): StructuresFrame[] | undefined {
  if (id === 'stack') return sample<StructuresFrame>(stackFrames());
  if (id === 'queue') return sample<StructuresFrame>(queueFrames());
  if (id === 'linked-list') return sample<StructuresFrame>(listFrames());
  if (id === 'min-heap') return sample<StructuresFrame>(heapFrames());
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

/** A pile of slots, bottom first. A popped value is pink and has slid off to the side, clear of the pile. */
function StackPicture({ frame }: { frame: StackFrame }) {
  const width = 24;
  const height = 10;
  const left = 12;
  const aside = left + width + 8;
  const top = (slot: number) => 40 - slot * (height + 1);
  return (
    <Canvas>
      {frame.slots.map((_, slot) => (
        <Box key={`slot${slot}`} x={left} y={top(slot)} w={width} h={height} tone="faint" />
      ))}
      {frame.slots.map(
        (cell, slot) =>
          cell && (
            <Box
              key={cell.id}
              w={width}
              h={height}
              tone={tone[cell.state]}
              text={cell.value}
              slide={{ x: cell.state === 'removed' ? aside : left, y: top(slot) }}
              opacity={cell.state === 'removed' ? 0.7 : 1}
            />
          ),
      )}
    </Canvas>
  );
}

/** A row of slots. "f" is over the front slot and "r" under the rear one; a value that left is pink and dim. */
function QueuePicture({ frame }: { frame: QueueFrame }) {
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
      <g key="rear" className="preview-move" style={{ transform: `translate(${middle(frame.rear)}px, 44px)` }}>
        <Label x={0} y={0} text="r" tone="idle" size={8} />
      </g>
    </Canvas>
  );
}

/**
 * Nodes joined by links, head ("h") first. An unlinked node drops out of the row and the link passes over it.
 * An empty list is "h" over a faint empty place: head points at nothing yet.
 */
function ListPicture({ frame }: { frame: ListFrame }) {
  const row = slots(frame.room, 8);
  const y = 20;
  const height = 14;
  const live = frame.nodes.map((node, place) => ({ node, place })).filter(({ node }) => node.state !== 'removed');
  return (
    <Canvas>
      {live.length === 0 && <Box key="nothing" x={row.x(0)} y={y} w={row.width} h={height} tone="faint" />}
      {/* Each link is drawn back from the node it points at and travels with that node, so links glide too. */}
      {live.slice(1).map(({ node, place }, i) => (
        <g key={`link${node.id}`} className="preview-move" style={{ transform: `translate(${row.x(place)}px, ${y + height / 2}px)` }}>
          <Line from={[row.x(live[i].place) + row.width - row.x(place), 0]} to={[0, 0]} />
        </g>
      ))}
      {frame.nodes.map((node, place) => (
        <Box
          key={node.id}
          w={row.width}
          h={height}
          tone={tone[node.state]}
          text={node.value}
          slide={{ x: row.x(place), y: node.state === 'removed' ? y + 14 : y }}
          opacity={node.state === 'removed' ? 0.7 : 1}
        />
      ))}
      <g key="head" className="preview-move" style={{ transform: `translate(${row.x(live[0]?.place ?? 0) + row.width / 2}px, 16px)` }}>
        <Label x={0} y={0} text="h" tone="accent" size={8} />
      </g>
    </Canvas>
  );
}

/** Where the value at an index of the heap's array is drawn: the root on top, its children under it. */
function heapPlace(index: number) {
  const level = Math.floor(Math.log2(index + 1));
  const across = index - (2 ** level - 1);
  return { x: PAD + ((WIDTH - 2 * PAD) * (across + 0.5)) / 2 ** level, y: 13 + level * 15 };
}

/** The heap drawn as a tree. A value keeps its dot, so a swap shows as two dots changing places. */
function HeapPicture({ frame }: { frame: HeapFrame }) {
  return (
    <Canvas>
      {frame.items.slice(1).map((_, i) => {
        const child = heapPlace(i + 1);
        const parent = heapPlace(Math.floor(i / 2));
        return <Line key={`edge${i + 1}`} from={[parent.x, parent.y]} to={[child.x, child.y]} />;
      })}
      {frame.items.map((cell, index) => {
        const place = heapPlace(index);
        return (
          <g key={cell.id} className="preview-move" style={{ transform: `translate(${place.x}px, ${place.y}px)` }}>
            <Dot x={0} y={0} tone={tone[cell.state]} text={cell.value} />
          </g>
        );
      })}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const one = frame as StructuresFrame;
  if (one.kind === 'stack') return <StackPicture frame={one} />;
  if (one.kind === 'queue') return <QueuePicture frame={one} />;
  if (one.kind === 'list') return <ListPicture frame={one} />;
  return <HeapPicture frame={one} />;
}

export const kit: PreviewKit = { frames, Picture };
