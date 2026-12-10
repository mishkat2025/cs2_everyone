// The deque page: the circular array with its front and back pointers, the
// way round from the last slot to the first, and the same values read from
// front to back as the deque's user sees them. The steps come from logic/deque.ts.

import { motion } from 'motion/react';
import { Counter, CounterRow } from '../../components/ui';
import { Stage, ValueBox } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { pseudocode, sources } from './code/deque';
import { DEQUE_CAPACITY, dequeValues, emptyDeque, runDeque, type DequeState } from './logic/deque';
import { SvgBox, SvgTag, WideBox } from './parts';

// Sizes in the picture's own units.
const SLOT_W = 64;
const SLOT_H = 60;
const PITCH = 76;
const LEFT = 44; // room on each side for the line that goes round
const SLOT_Y = 50;
const WIDTH = LEFT * 2 + DEQUE_CAPACITY * PITCH - (PITCH - SLOT_W);
const HEIGHT = 190;
const slotX = (index: number) => LEFT + index * PITCH;
/** How far the picture may shrink before it scrolls instead: its smallest text is still about 11 pixels then. */
const SHRINK = 0.7;

/** A pointer name with a short arrow to its slot: front from above, back from below. */
function Pointer({ name, index, slide }: { name: 'front' | 'back'; index: number; slide: boolean }) {
  const above = name === 'front';
  const x = SLOT_W / 2;
  return (
    <g style={{ transform: `translate(${slotX(index)}px, 0px)`, transition: slide ? 'transform 0.25s' : 'none' }}>
      <SvgTag x={x} y={above ? 18 : 146} size={15}>
        {name}
      </SvgTag>
      <line x1={x} x2={x} y1={above ? 28 : 136} y2={above ? SLOT_Y - 6 : SLOT_Y + SLOT_H + 6} stroke="var(--accent)" strokeWidth={2} />
      <polygon
        points={
          above
            ? `${x},${SLOT_Y - 2} ${x - 5},${SLOT_Y - 9} ${x + 5},${SLOT_Y - 9}`
            : `${x},${SLOT_Y + SLOT_H + 2} ${x - 5},${SLOT_Y + SLOT_H + 9} ${x + 5},${SLOT_Y + SLOT_H + 9}`
        }
        fill="var(--accent)"
      />
    </g>
  );
}

/** The way round: from the right of the last slot, under the array, to the left of the first. Lit when a pointer has just wrapped. */
function WrapLine({ lit }: { lit: boolean }) {
  const mid = SLOT_Y + SLOT_H / 2;
  const right = slotX(DEQUE_CAPACITY - 1) + SLOT_W;
  const left = LEFT;
  const bottom = 174;
  const stroke = lit ? 'var(--compare)' : 'var(--line-strong)';
  const head = (x: number, dir: 1 | -1) => `${x},${mid} ${x + dir * 8},${mid - 5} ${x + dir * 8},${mid + 5}`;
  return (
    <g style={{ transition: 'stroke 0.2s' }}>
      <path
        d={`M ${right + 8} ${mid} H ${right + 22} V ${bottom} H ${left - 22} V ${mid} H ${left - 8}`}
        fill="none"
        stroke={stroke}
        strokeWidth={lit ? 2.5 : 1.5}
        strokeLinejoin="round"
      />
      <polygon points={head(right + 2, 1)} fill={stroke} />
      <polygon points={head(left - 2, -1)} fill={stroke} />
    </g>
  );
}

function DequeView({ state }: { state: DequeState }) {
  const values = dequeValues(state);
  const wrapped = state.moved?.wrapped ?? false;
  const label = `Array of ${DEQUE_CAPACITY} slots. front is slot ${state.front}, back is slot ${state.back}. ${state.slots
    .map((cell, i) => `Slot ${i}: ${cell ? cell.value : 'empty'}`)
    .join(', ')}.`;

  return (
    <Stage caption={`An array of ${DEQUE_CAPACITY} slots used as a circle. front is the first value; back is the free slot just after the last one.`}>
      <div className="flex flex-col gap-6">
        <WideBox width={WIDTH} min={WIDTH * SHRINK}>
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block w-full" role="img" aria-label={label}>
            <WrapLine lit={wrapped} />
            {state.slots.map((cell, i) => (
              <g key={i}>
                <SvgBox
                  x={slotX(i)}
                  y={SLOT_Y}
                  width={SLOT_W}
                  height={SLOT_H}
                  state={cell?.state ?? 'idle'}
                  dashed={!cell}
                  hollow={!cell}
                  fontSize={22}
                >
                  {cell ? cell.value : undefined}
                </SvgBox>
                <text x={slotX(i) + 6} y={SLOT_Y + 16} fontFamily="var(--font-mono)" fontSize={15} fill={cell && cell.state !== 'idle' ? 'var(--on-signal)' : 'var(--muted)'}>
                  {i}
                </text>
              </g>
            ))}
            <Pointer name="front" index={state.front} slide={!(wrapped && state.moved?.pointer === 'front')} />
            <Pointer name="back" index={state.back} slide={!(wrapped && state.moved?.pointer === 'back')} />
          </svg>
        </WideBox>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          {/* The same values in the order the deque hands them out. */}
          <div className="min-w-0">
            <p className="m-0 mb-2 text-sm text-ink-2">The deque as its user sees it, front to back</p>
            <div className="scroll-thin flex items-center gap-2 overflow-x-auto pb-1">
              <span className="shrink-0 text-sm text-muted">front end</span>
              {values.length === 0 && <span className="h-11 min-w-24 rounded-lg border border-dashed border-line-strong" aria-hidden="true" />}
              {values.map((cell) => (
                <motion.span key={cell.id} layout transition={{ type: 'spring', stiffness: 380, damping: 32 }} className="shrink-0">
                  <ValueBox value={cell.value} state={cell.state} />
                </motion.span>
              ))}
              <span className="shrink-0 text-sm text-muted">back end</span>
            </div>
          </div>
          <CounterRow>
            <Counter label="Front" value={state.front} />
            <Counter label="Back" value={state.back} />
            <Counter label="Size" value={`${state.size} of ${DEQUE_CAPACITY}`} />
          </CounterRow>
        </div>

        <p className="m-0 min-h-6 font-mono text-base text-ink">
          {state.calc ?? <span className="font-sans text-sm text-muted">The index sums appear here as the pointers move.</span>}
        </p>
      </div>
    </Stage>
  );
}

export const deque = defineStructure<DequeState>({
  id: 'deque',
  name: 'Deque',
  aka: 'double-ended queue, ArrayDeque',
  summary:
    'A queue that is open at both ends: values can join or leave at the front and at the back, each in one step. It can stand in for a stack or a queue.',
  stats: [
    { label: 'Push either end', value: 'O(1)' },
    { label: 'Pop either end', value: 'O(1)' },
    { label: 'Pointers', value: 'front, back' },
    { label: 'Capacity here', value: String(DEQUE_CAPACITY) },
  ],
  howItWorks: [
    'The values sit in an array used as a circle: the slot after the last one is slot 0, and the slot before slot 0 is the last one.',
    '"front" is the index of the first value. "back" is the index just after the last value, where the next value pushed at the back will go.',
    'pushBack writes at back and moves back on by one. popBack does the reverse: it moves back one slot towards the front and reads the value there.',
    'pushFront moves front one slot back and writes there. popFront reads at front and moves front on by one.',
    'Moving back from slot 0 would give −1, so the sum adds the capacity before taking the remainder: (0 − 1 + 8) mod 8 = 7. That is the wrap round.',
    'front and back are equal both when the deque is empty and when it is full, so a size counter tells the two apart.',
    'Using only pushBack and popFront gives a queue. Using only pushBack and popBack gives a stack.',
  ],
  pseudocode,
  sources,
  operations: [
    { name: 'pushFront', takesValue: true },
    { name: 'pushBack', takesValue: true },
    { name: 'popFront', takesValue: false },
    { name: 'popBack', takesValue: false },
  ],
  defaultOps: 'pushBack 5, pushBack 8, pushFront 3, pushFront 9, popBack, pushBack 6, popFront, popFront, pushFront 1',
  presets: [
    { label: 'Both ends', ops: 'pushBack 5, pushBack 8, pushFront 3, pushFront 9, popBack, pushBack 6, popFront, popFront, pushFront 1' },
    { label: 'Wrap round the front', ops: 'pushFront 1, pushFront 2, pushFront 3, pushFront 4, popBack, popBack, popBack, popBack' },
    { label: 'Use it as a stack', ops: 'pushBack 1, pushBack 2, pushBack 3, popBack, popBack, popBack' },
    { label: 'Use it as a queue', ops: 'pushBack 1, pushBack 2, pushBack 3, popFront, pushBack 4, popFront, popFront' },
    {
      label: 'Full, then empty',
      ops: 'pushFront 1, pushBack 2, pushFront 3, pushBack 4, pushFront 5, pushBack 6, pushFront 7, pushBack 8, pushFront 9, popFront, popBack, popFront, popBack, popFront, popBack, popFront, popBack, popFront',
    },
  ],
  empty: emptyDeque,
  run: runDeque,
  View: DequeView,
});
