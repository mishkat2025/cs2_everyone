// The preview for the three sorts that never compare two array values to find their place: counting, radix
// and bucket sort. Each is a miniature run of the sort's own steps. The values are small cards that leave
// the array row at the top, pass through the count table or the buckets, and come back in order.

import { bucketSort } from '../../packs/sorting/bucketSort';
import { countingSort } from '../../packs/sorting/countingSort';
import type { CardView, DistStep, DistributionSort, Mark } from '../../packs/sorting/distribution';
import { radixSort } from '../../packs/sorting/radixSort';
import { sample, type PreviewKit } from '../index';
import { Box, Canvas, Line, PAD, WIDTH, slots, type Tone } from '../parts';

export const ids = ['counting-sort', 'radix-sort', 'bucket-sort'];

type Kind = 'counting' | 'radix' | 'bucket';

/** The sort, its small fixed input and (for bucket sort) the number of buckets. */
export const RUNS: Record<string, { kind: Kind; sort: DistributionSort; input: number[]; option?: number }> = {
  // Five one-digit values with one repeat, so one count cell reaches 2. The largest is 3: four count cells.
  'counting-sort': { kind: 'counting', sort: countingSort, input: [2, 0, 3, 2, 1] },
  // Four two-digit values: two passes. Two values share a ones digit and two share a tens digit, so a bucket
  // holds two cards in each pass, and the digits in use are far enough apart for the cards not to touch.
  'radix-sort': { kind: 'radix', sort: radixSort, input: [52, 17, 35, 12] },
  // Five values over four buckets of 25. Two land in the same bucket in the wrong order, so the sort inside
  // a bucket has one swap to do.
  'bucket-sort': { kind: 'bucket', sort: bucketSort, input: [68, 15, 80, 30, 62], option: 4 },
};

/** One card, and where the sort has it at this moment. */
export interface CardAt {
  id: number;
  value: number;
  tone: Tone;
  /** In the array, in a bucket or in the output array. */
  where: 'array' | 'bucket' | 'output';
  /** The slot of the array or output, or the number of the bucket. */
  at: number;
  /** In a bucket: how far from the front, 0 being the front. */
  depth: number;
}

export type SortingFrame =
  | { kind: 'counting'; cards: CardAt[]; counts: { value: number; tone: Tone }[]; scale: number }
  | { kind: 'radix' | 'bucket'; cards: CardAt[]; buckets: Tone[] };

const tones: Record<Mark, Tone> = { idle: 'idle', look: 'look', moved: 'move', done: 'done' };

/** Every card of a step with its place, always in the same order so each card keeps its box and can glide. */
function cardsOf(step: DistStep): CardAt[] {
  const cards: CardAt[] = [];
  const add = (card: CardView | undefined, where: CardAt['where'], at: number, depth = 0) => {
    if (card) cards.push({ id: card.id, value: card.value, tone: tones[card.mark], where, at, depth });
  };
  step.array.forEach((card, at) => add(card, 'array', at));
  step.output?.forEach((card, at) => add(card, 'output', at));
  step.buckets?.forEach((bucket, at) => bucket.cards.forEach((card, depth) => add(card, 'bucket', at, depth)));
  return cards.sort((a, b) => a.id - b.id);
}

function frameOf(kind: Kind, step: DistStep): SortingFrame {
  const cards = cardsOf(step);
  if (kind === 'counting') {
    const counts = step.counts!;
    return { kind, cards, counts: counts.cells.map((cell) => ({ value: cell.value, tone: tones[cell.mark] })), scale: counts.scale };
  }
  return { kind, cards, buckets: step.buckets!.map((bucket) => tones[bucket.mark]) };
}

function frames(id: string): SortingFrame[] | undefined {
  const run = RUNS[id];
  if (!run) return undefined;
  // The sort's first step is already the stage: the unsorted array above an empty table or empty buckets.
  return sample(run.sort.run(run.input, run.option).map((step) => frameOf(run.kind, step)));
}

const CARD_H = 10;
/** The top of the array row. */
const TOP = PAD;

/** The dim outlines of a row's slots: a slot shows empty while its card is away. */
function Row({ count, y, width, x }: { count: number; y: number; width: number; x: (i: number) => number }) {
  return Array.from({ length: count }, (_, i) => <Box key={`slot${y}-${i}`} x={x(i)} y={y} w={width} h={CARD_H} tone="faint" />);
}

// Counting sort: the array on top, the count table as little bars in the middle, the output row below.
// A bar grows as its value is counted; then each card drops into the output place its count gives it.
function Counting({ frame }: { frame: Extract<SortingFrame, { kind: 'counting' }> }) {
  const row = slots(frame.cards.length);
  const cells = slots(frame.counts.length, 4, 16, WIDTH - 16);
  const OUT = 40;
  const FLOOR = 37;
  return (
    <Canvas>
      <Row count={frame.cards.length} y={TOP} width={row.width} x={row.x} />
      <Row count={frame.cards.length} y={OUT} width={row.width} x={row.x} />
      {frame.counts.map((cell, v) => {
        // An empty cell still shows as a low stub, so the table is there from the first frame.
        const height = 2 + (cell.value / Math.max(frame.scale, 1)) * 14;
        return <Box key={`count${v}`} x={cells.x(v)} y={FLOOR - height} w={cells.width} h={height} tone={cell.tone} />;
      })}
      {frame.cards.map((card) => (
        <Box key={card.id} w={row.width} h={CARD_H} tone={card.tone} text={card.value} slide={{ x: row.x(card.at), y: card.where === 'output' ? OUT : TOP }} />
      ))}
    </Canvas>
  );
}

// Radix and bucket sort: the array on top, the buckets as short shelves along the bottom. Cards drop onto
// the shelf of their digit (radix) or their range (bucket) and stack up, then go back to the array in order.
function Buckets({ frame }: { frame: Extract<SortingFrame, { kind: 'radix' | 'bucket' }> }) {
  const CARD_W = 10;
  const SHELF = 49;
  const row = slots(frame.cards.length);
  const shelves = slots(frame.buckets.length, frame.kind === 'radix' ? 1.5 : 3);
  const centred = (slot: { width: number; x: (i: number) => number }, i: number) => slot.x(i) + (slot.width - CARD_W) / 2;
  return (
    <Canvas>
      <Row count={frame.cards.length} y={TOP} width={CARD_W} x={(i) => centred(row, i)} />
      {frame.buckets.map((tone, b) => (
        <Line key={`shelf${b}`} from={[shelves.x(b), SHELF]} to={[shelves.x(b) + shelves.width, SHELF]} tone={tone} width={1.5} />
      ))}
      {frame.cards.map((card) => (
        <Box
          key={card.id}
          w={CARD_W}
          h={CARD_H}
          size={7}
          tone={card.tone}
          text={card.value}
          slide={
            card.where === 'bucket'
              ? // The front of a bucket rests on the shelf; later arrivals stack on top of it.
                { x: centred(shelves, card.at), y: SHELF - 2 - CARD_H - card.depth * (CARD_H + 1) }
              : { x: centred(row, card.at), y: TOP }
          }
        />
      ))}
    </Canvas>
  );
}

function Picture({ frame }: { frame: unknown }) {
  const picture = frame as SortingFrame;
  return picture.kind === 'counting' ? <Counting frame={picture} /> : <Buckets frame={picture} />;
}

export const kit: PreviewKit = { frames, Picture };
