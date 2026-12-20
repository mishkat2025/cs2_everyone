// The preview for the sorts and searches: five bars, coloured and moved by the algorithm's own steps.

import { algorithms } from '../../dsa';
import { barState, isDimmed, type BarState } from '../../dsa/ArrayBars';
import type { Algorithm, ArrayStep } from '../../dsa/types';
import { cocktailSort } from '../../packs/sorting/cocktailSort';
import { combSort } from '../../packs/sorting/combSort';
import { shellSort } from '../../packs/sorting/shellSort';
import { sample, type PreviewKit } from '../index';

const all: Algorithm[] = [...algorithms, shellSort, cocktailSort, combSort];

/** Small enough to read at a glance, mixed enough that every sort has work to do. */
/** The topics this kit draws. */
export const ids = [
  'linear-search',
  'binary-search',
  'bubble-sort',
  'selection-sort',
  'insertion-sort',
  'merge-sort',
  'quick-sort',
  'heap-sort',
  'shell-sort',
  'cocktail-sort',
  'comb-sort',
];

export const VALUES = [3, 5, 1, 4, 2];
export const TARGET = 4;

interface Bar {
  id: number;
  value: number;
  /** Where it stands, counted from the left. */
  place: number;
  state: BarState;
  dim: boolean;
}

export type BarsFrame = Bar[];

const frameOf = (step: Pick<ArrayStep, 'array' | 'ids' | 'compare' | 'moved' | 'sorted' | 'found' | 'range'>): BarsFrame =>
  step.array
    .map((value, place) => ({ id: step.ids[place], value, place, state: barState(step as ArrayStep, place), dim: isDimmed(step as ArrayStep, place) }))
    // Always in the same order, so each bar keeps its element and can slide to its new place.
    .sort((a, b) => a.id - b.id);

function frames(id: string): BarsFrame[] | undefined {
  const algorithm = all.find((one) => one.id === id);
  if (!algorithm) return undefined;
  const values = algorithm.needsSorted ? [...VALUES].sort((x, y) => x - y) : VALUES;
  const start = frameOf({ array: values, ids: values.map((_, i) => i), compare: [], moved: [], sorted: [] });
  return sample([start, ...algorithm.run(values, TARGET).map(frameOf)]);
}

// Written out in full so Tailwind can see the class names.
const fill: Record<BarState, string> = {
  found: 'fill-done',
  moved: 'fill-swap',
  compare: 'fill-compare',
  sorted: 'fill-done',
  idle: 'fill-bar',
};

const WIDTH = 80;
const HEIGHT = 56;
const PAD = 7;

function Picture({ frame }: { frame: unknown }) {
  const bars = frame as BarsFrame;
  const slot = (WIDTH - 2 * PAD) / bars.length;
  const tallest = Math.max(...bars.map((bar) => bar.value));
  return (
    <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="block h-full w-full" focusable="false">
      {bars.map((bar) => {
        const height = 8 + (bar.value / tallest) * (HEIGHT - 2 * PAD - 8);
        return (
          <rect
            key={bar.id}
            x={slot * 0.15}
            y={HEIGHT - PAD - height}
            width={slot * 0.7}
            height={height}
            rx={1.5}
            className={`preview-move ${fill[bar.state]}`}
            style={{ transform: `translateX(${PAD + bar.place * slot}px)`, opacity: bar.dim ? 0.3 : 1 }}
          />
        );
      })}
    </svg>
  );
}

export const kit: PreviewKit = { frames, Picture };
