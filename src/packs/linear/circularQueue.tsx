// The circular queue page: the slots drawn as a ring, with front and rear as
// two hands that turn as values join and leave, and the two tests that tell
// an empty queue from a full one. The steps come from logic/circularQueue.ts.

import { Counter, CounterRow, cx } from '../../components/ui';
import { Stage, ValueBox } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { pseudocode, sources } from './code/circularQueue';
import { RING_SLOTS, emptyRing, ringCount, ringIsEmpty, ringIsFull, runCircularQueue, type RingState } from './logic/circularQueue';
import { SvgTag, WideBox, boxFill, boxInk } from './parts';

// Sizes in the picture's own units.
const WIDTH = 480;
const HEIGHT = 440;
const CX = 240;
const CY = 220;
const INNER = 70;
const OUTER = 150;
const STEP = 360 / RING_SLOTS;
/**
 * The ring shrinks to fit a phone rather than scroll: half a ring cannot be
 * read at all. Its index labels are small then, but the memory row below
 * repeats them.
 */
const MIN_WIDTH = 260;

/** A point at radius r and angle a (degrees, 0 at the top, turning clockwise). */
const at = (r: number, a: number) => [CX + r * Math.sin((a * Math.PI) / 180), CY - r * Math.cos((a * Math.PI) / 180)] as const;

/** The outline of one slot: a piece of the ring, with a small gap either side. */
function sector(index: number) {
  const a0 = index * STEP - STEP / 2 + 1.2;
  const a1 = index * STEP + STEP / 2 - 1.2;
  const [x0, y0] = at(OUTER, a0);
  const [x1, y1] = at(OUTER, a1);
  const [x2, y2] = at(INNER, a1);
  const [x3, y3] = at(INNER, a0);
  return `M ${x0} ${y0} A ${OUTER} ${OUTER} 0 0 1 ${x1} ${y1} L ${x2} ${y2} A ${INNER} ${INNER} 0 0 0 ${x3} ${y3} Z`;
}

/**
 * A pointer drawn as a hand that turns round the centre. `moves` is how far it
 * has turned in all, so passing slot 0 keeps it turning the same way.
 */
function Hand({ moves, outside }: { moves: number; outside: boolean }) {
  // front points in from outside the ring; rear points out from the centre.
  const [from, to] = outside ? [OUTER + 36, OUTER + 6] : [8, INNER - 4];
  const dir = outside ? 1 : -1;
  return (
    <g style={{ transform: `rotate(${moves * STEP}deg)`, transformOrigin: `${CX}px ${CY}px`, transition: 'transform 0.3s' }}>
      <line x1={CX} y1={CY - from} x2={CX} y2={CY - to - dir * 6} stroke="var(--accent)" strokeWidth={2.5} />
      <polygon points={`${CX},${CY - to} ${CX - 6},${CY - to - dir * 9} ${CX + 6},${CY - to - dir * 9}`} fill="var(--accent)" />
    </g>
  );
}

/** A pointer's name, placed beside its hand. It slides rather than turns, so the text stays upright. */
function HandTag({ index, radius, name }: { index: number; radius: number; name: string }) {
  const [x, y] = at(radius, index * STEP);
  return (
    <g style={{ transform: `translate(${x}px, ${y}px)`, transition: 'transform 0.3s' }}>
      <SvgTag x={0} y={0} size={16}>
        {name}
      </SvgTag>
    </g>
  );
}

function Ring({ state }: { state: RingState }) {
  const full = ringIsFull(state);
  const label = `Ring of ${RING_SLOTS} slots. front is slot ${state.front}, rear is slot ${state.rear}. ${state.slots
    .map((cell, i) => `Slot ${i}: ${cell ? cell.value : 'empty'}`)
    .join(', ')}.`;
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="img" aria-label={label}>
      {state.slots.map((cell, i) => {
        const [vx, vy] = at((INNER + OUTER) / 2 - 4, i * STEP);
        const [ix, iy] = at(OUTER - 14, i * STEP);
        const filled = cell !== undefined;
        return (
          <g key={i} opacity={cell?.state === 'removed' ? 0.75 : 1}>
            <path
              d={sector(i)}
              fill={filled ? boxFill[cell.state] : 'transparent'}
              stroke="var(--line-strong)"
              strokeWidth={1.5}
              strokeDasharray={!filled || cell.state === 'removed' ? '4 3' : undefined}
              style={{ transition: 'fill 0.2s' }}
            />
            <text x={ix} y={iy} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={16} fill={filled && cell.state !== 'idle' ? 'var(--on-signal)' : 'var(--muted)'}>
              {i}
            </text>
            {filled ? (
              <text x={vx} y={vy} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={26} fontWeight={700} fill={boxInk(cell.state)}>
                {cell.value}
              </text>
            ) : (
              // When the queue is full, the slot at rear is the one that is always kept free.
              full &&
              i === state.rear && (
                <text x={vx} y={vy} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-sans)" fontSize={14} fill="var(--ink-2)">
                  kept free
                </text>
              )
            )}
          </g>
        );
      })}
      <circle cx={CX} cy={CY} r={5} fill="var(--accent)" />
      <Hand moves={state.rearMoves} outside={false} />
      <Hand moves={state.frontMoves} outside />
      <HandTag index={state.rear} radius={38} name="rear" />
      <HandTag index={state.front} radius={OUTER + 52} name="front" />
    </svg>
  );
}

/** One of the two tests, with the numbers of this moment filled in. */
function Test({ title, sum, holds, active }: { title: string; sum: string; holds: boolean; active: boolean }) {
  return (
    <div className={cx('rounded-lg border px-3 py-2 transition-colors duration-200', active ? 'border-compare bg-compare/20' : 'border-line')}>
      <p className="m-0 text-sm text-ink-2">{title}</p>
      <p className="m-0 mt-1 flex items-baseline justify-between gap-3">
        <span className="font-mono text-base text-ink">{sum}</span>
        <span className="text-sm font-semibold text-ink">{holds ? 'yes' : 'no'}</span>
      </p>
    </div>
  );
}

function CircularQueueView({ state }: { state: RingState }) {
  const after = (state.rear + 1) % RING_SLOTS;
  return (
    <Stage caption={`${RING_SLOTS} slots in a ring: after slot ${RING_SLOTS - 1} comes slot 0. front points in from outside, rear points out from the centre.`}>
      {/*
        A container, so the tests go beside the ring only when the board itself
        is wide enough (the @3xl classes). Beside the code on a laptop it is not,
        and they go underneath.
      */}
      <div className="@container">
        <div className="grid gap-6 @3xl:grid-cols-[minmax(0,1fr)_minmax(0,22rem)] @3xl:items-center">
          <WideBox width={WIDTH} min={MIN_WIDTH} grow={1.1}>
            <Ring state={state} />
          </WideBox>

          <div className="flex min-w-0 flex-col gap-4">
            <div className="flex flex-col gap-2">
              <Test
                title="Empty when front = rear"
                sum={`${state.front} = ${state.rear}`}
                holds={ringIsEmpty(state)}
                active={state.checking === 'empty'}
              />
              <Test
                title={`Full when (rear + 1) mod ${RING_SLOTS} = front`}
                sum={`(${state.rear} + 1) mod ${RING_SLOTS} = ${after}, front = ${state.front}`}
                holds={ringIsFull(state)}
                active={state.checking === 'full'}
              />
            </div>

            <CounterRow>
              <Counter label="Front" value={state.front} />
              <Counter label="Rear" value={state.rear} />
              <Counter label="Values" value={`${ringCount(state)} of ${RING_SLOTS - 1}`} />
            </CounterRow>

            {/* The ring is only a way of drawing it: in memory the slots sit in a row. */}
            <div>
              <p className="m-0 mb-2 text-sm text-ink-2">The same slots as they sit in memory</p>
              <div className="grid grid-cols-8 gap-1">
                {state.slots.map((cell, i) => (
                  <div key={i} className="flex min-w-0 flex-col items-center gap-1">
                    <ValueBox value={cell?.value} state={cell?.state} className="h-9! w-full min-w-0! px-0! text-sm!" />
                    <span className="font-mono text-xs text-muted">{i}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    </Stage>
  );
}

export const circularQueue = defineStructure<RingState>({
  id: 'circular-queue',
  name: 'Circular queue',
  aka: 'ring buffer, circular buffer',
  summary:
    'A queue in a fixed array whose end joins its start, so freed slots are used again. Keyboard buffers, audio streams and network cards all use one.',
  stats: [
    { label: 'Enqueue', value: 'O(1)' },
    { label: 'Dequeue', value: 'O(1)' },
    { label: 'Slots', value: String(RING_SLOTS) },
    { label: 'Values at most', value: String(RING_SLOTS - 1) },
  ],
  howItWorks: [
    'The values sit in an array of 8 slots, drawn as a ring because the slot after 7 is 0 again.',
    '"front" is the slot of the oldest value. "rear" is the slot the next value goes into.',
    'Enqueue stores the value at rear and moves rear on one slot. Dequeue reads the value at front and moves front on one slot. Both hands only ever turn one way.',
    'Moving on is "add 1, then take the remainder after dividing by 8", so slot 7 is followed by slot 0 and the freed slots are used again.',
    'There is no size counter. The queue is empty when front = rear.',
    'If all 8 slots could be filled, rear would come round to front and a full queue would look empty. So one slot is always kept free: the queue is full when (rear + 1) mod 8 = front, with 7 values in it.',
  ],
  pseudocode,
  sources,
  operations: [
    { name: 'enqueue', takesValue: true },
    { name: 'dequeue', takesValue: false },
    { name: 'peek', takesValue: false },
  ],
  defaultOps: 'enqueue 5, enqueue 12, enqueue 8, dequeue, enqueue 3, peek, dequeue, enqueue 7, dequeue',
  presets: [
    { label: 'Join and leave', ops: 'enqueue 5, enqueue 12, enqueue 8, dequeue, enqueue 3, peek, dequeue, enqueue 7, dequeue' },
    {
      label: 'Fill it up',
      ops: 'enqueue 1, enqueue 2, enqueue 3, enqueue 4, enqueue 5, enqueue 6, enqueue 7, enqueue 8',
    },
    {
      label: 'Go all the way round',
      ops: 'enqueue 1, enqueue 2, enqueue 3, enqueue 4, enqueue 5, dequeue, dequeue, dequeue, dequeue, enqueue 6, enqueue 7, enqueue 8, enqueue 9, dequeue, dequeue',
    },
    { label: 'Empty queue', ops: 'enqueue 7, dequeue, dequeue, peek' },
  ],
  empty: emptyRing,
  run: runCircularQueue,
  View: CircularQueueView,
});
