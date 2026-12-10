// The open addressing page: one row of slots, the hops of the current probe
// drawn as arcs above it, pointer tags under it, and brackets under the runs
// of taken slots (the clusters). The steps come from probing.ts.

import { useId } from 'react';
import { Counter, CounterRow } from '../../components/ui';
import { Stage } from '../../structures/parts';
import { defineStructure, type CellState } from '../../structures/types';
import { PROBE_SIZE, clusters, emptyProbe, runProbing, type ProbeSlot, type ProbeState } from './probing';
import { probingPseudocode, probingSources } from './probingCode';
import { HashSum, LoadMeter, SvgTag } from './parts';

export const PROBING_SUMMARY =
  'Every key lives in the array itself. When its slot is taken, it walks to the next free one. Fast and compact, as long as the table stays well under full.';

// Sizes in the picture's own units. The picture never shrinks below this width, so its text stays readable.
const SLOT = 52;
const GAP = 6;
const LEFT = 16;
const WIDTH = LEFT * 2 + PROBE_SIZE * SLOT + (PROBE_SIZE - 1) * GAP;
const INDEX_Y = 74;
const SLOT_Y = 86;
const TAGS_Y = SLOT_Y + SLOT + 8;
const BRACKET_Y = TAGS_Y + 3 * 24 + 6;
const HEIGHT = BRACKET_Y + 34;

const left = (i: number) => LEFT + i * (SLOT + GAP);
const mid = (i: number) => left(i) + SLOT / 2;

// Fill and outline for each state. Written out so every colour comes from a token.
const look: Record<CellState, { fill: string; opacity: number; stroke: string; text: string }> = {
  idle: { fill: 'var(--raised)', opacity: 1, stroke: 'var(--line-strong)', text: 'var(--ink)' },
  active: { fill: 'var(--compare)', opacity: 0.2, stroke: 'var(--compare)', text: 'var(--ink)' },
  new: { fill: 'var(--done)', opacity: 0.2, stroke: 'var(--done)', text: 'var(--ink)' },
  found: { fill: 'var(--done)', opacity: 1, stroke: 'var(--done)', text: 'var(--on-signal)' },
  removed: { fill: 'var(--danger)', opacity: 0.15, stroke: 'var(--swap)', text: 'var(--ink-2)' },
};

function SlotShape({ slot, index }: { slot: ProbeSlot; index: number }) {
  const x = left(index);
  const cx = mid(index);
  const cy = SLOT_Y + SLOT / 2;
  // A tombstone is always dashed and pink-red, unless the probe is looking at it right now.
  const state: CellState = slot.kind === 'tomb' && slot.state === 'idle' ? 'removed' : slot.state;
  const style = slot.kind === 'empty' && state === 'idle' ? { fill: 'var(--surface)', opacity: 1, stroke: 'var(--line-strong)', text: 'var(--muted)' } : look[state];
  const dashed = slot.kind !== 'key' || state === 'removed';
  return (
    <g>
      <rect x={x} y={SLOT_Y} width={SLOT} height={SLOT} rx={5} fill="var(--surface)" />
      <rect
        x={x + 0.75}
        y={SLOT_Y + 0.75}
        width={SLOT - 1.5}
        height={SLOT - 1.5}
        rx={5}
        fill={style.fill}
        fillOpacity={style.opacity}
        stroke={style.stroke}
        strokeWidth={1.5}
        strokeDasharray={dashed ? '5 4' : undefined}
        style={{ transition: 'fill 0.2s, stroke 0.2s' }}
      />
      {slot.kind === 'key' && (
        <text x={cx} y={cy} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={20} fontWeight={700} fill={style.text}>
          {slot.key}
        </text>
      )}
      {/* A key thrown away by erase, or a duplicate: struck through. */}
      {slot.kind === 'key' && state === 'removed' && <line x1={cx - 15} y1={cy} x2={cx + 15} y2={cy} stroke="var(--swap)" strokeWidth={2} />}
      {slot.kind === 'tomb' && (
        <>
          <text x={cx} y={cy - 8} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={14} fontWeight={700} fill="var(--ink)">
            tomb
          </text>
          <text x={cx} y={cy + 13} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)" textDecoration="line-through">
            {slot.key}
          </text>
        </>
      )}
    </g>
  );
}

function ProbeView({ state }: { state: ProbeState }) {
  // Marker ids must be unique on the page; useId gives one, cleaned of characters a url() reference dislikes.
  const arrow = `probe${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`;
  const size = state.slots.length;
  const runs = clusters(state.slots);
  const longest = Math.max(0, ...runs.map((run) => run.length));
  const at = state.path[state.path.length - 1];

  // One hop per pair of slots in the path. A hop from the last slot to slot 0 wraps round the end.
  const hops = state.path.slice(1).map((to, k) => ({ from: state.path[k], to, latest: k === state.path.length - 2 }));
  const y = SLOT_Y - 2;

  const tagsFor = (i: number) => [i === state.home && state.key !== undefined ? 'home' : '', i === at ? 'i' : '', i === state.free ? 'free' : ''].filter(Boolean);

  const label = `A table of ${size} slots. ${state.slots
    .map((slot, i) => `Slot ${i}: ${slot.kind === 'key' ? slot.key : slot.kind === 'tomb' ? 'tombstone' : 'empty'}`)
    .join(', ')}.`;

  return (
    <Stage caption="Each box is a slot of the array. A key that finds its home slot taken moves along to the right, wrapping round from the last slot to the first.">
      <div className="flex flex-col gap-5">
        <div className="@container">
          <div className="grid gap-3 @xl:grid-cols-2">
            <HashSum
              title="Home slot"
              idle="key mod 10: the last digit of the key."
              sum={state.key !== undefined && state.home !== undefined ? `${state.key} mod ${size} = ${state.home}` : undefined}
              detail={state.key !== undefined ? `${state.key} = ${Math.floor(state.key / size)} × ${size} + ${state.key % size}` : undefined}
            />
            <LoadMeter count={state.count} size={size} limit={0.7} scale={1} limitLabel="Past about 0.7 (the line), clusters join up and probes get long." />
          </div>
        </div>

        <div className="scroll-thin overflow-x-auto">
          {/* Never drawn narrower than 93% of its own width, so its smallest text stays at least 12px. */}
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} className="mx-auto block w-full max-w-5xl" style={{ minWidth: Math.round(WIDTH * 0.93) }} role="img" aria-label={label}>
            <defs>
              <marker id={`${arrow}-now`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
                <path d="M0 0L10 5L0 10z" fill="var(--compare)" />
              </marker>
              <marker id={`${arrow}-before`} viewBox="0 0 10 10" refX="8" refY="5" markerWidth="4.5" markerHeight="4.5" orient="auto-start-reverse">
                <path d="M0 0L10 5L0 10z" fill="var(--ink-2)" />
              </marker>
            </defs>

            {hops.map((hop, k) => {
              const stroke = hop.latest ? 'var(--compare)' : 'var(--ink-2)';
              const marker = `url(#${arrow}-${hop.latest ? 'now' : 'before'})`;
              if (hop.to === (hop.from + 1) % size && hop.to !== 0) {
                // Start and end beside the index numbers, not on top of them.
                const x1 = mid(hop.from) + 10;
                const x2 = mid(hop.to) - 10;
                return (
                  <path
                    key={k}
                    d={`M${x1} ${y}Q${(x1 + x2) / 2} ${y - 46} ${x2} ${y}`}
                    fill="none"
                    stroke={stroke}
                    strokeWidth={hop.latest ? 3 : 2}
                    markerEnd={marker}
                  />
                );
              }
              // Wrapping round: off the right edge, and back in from the left.
              return (
                <g key={k}>
                  <path d={`M${mid(hop.from) + 10} ${y}Q${mid(hop.from) + 30} ${y - 46} ${WIDTH - 4} ${y - 34}`} fill="none" stroke={stroke} strokeWidth={hop.latest ? 3 : 2} strokeDasharray="6 4" />
                  <path d={`M4 ${y - 34}Q${mid(0) - 26} ${y - 46} ${mid(0) - 10} ${y}`} fill="none" stroke={stroke} strokeWidth={hop.latest ? 3 : 2} strokeDasharray="6 4" markerEnd={marker} />
                </g>
              );
            })}

            {state.slots.map((_, i) => (
              <text key={`index-${i}`} x={mid(i)} y={INDEX_Y} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={14} fill="var(--muted)">
                {i}
              </text>
            ))}
            {state.slots.map((slot, i) => (
              <SlotShape key={`slot-${i}`} slot={slot} index={i} />
            ))}
            {state.slots.map((_, i) =>
              tagsFor(i).map((tag, row) => <SvgTag key={`tag-${i}-${tag}`} x={mid(i)} y={TAGS_Y + row * 24}>{tag}</SvgTag>),
            )}

            {/* The clusters: runs of slots that are not empty. A run that wraps round is drawn in two pieces. */}
            {runs
              .filter((run) => run.length >= 2)
              .map((run) => {
                const end = run.start + run.length - 1;
                const pieces = end < size ? [[run.start, end]] : [[run.start, size - 1], [0, end - size]];
                const isLongest = run.length === longest;
                const stroke = isLongest ? 'var(--ink-2)' : 'var(--line-strong)';
                return (
                  <g key={`run-${run.start}`}>
                    {pieces.map(([a, b]) => (
                      <path
                        key={a}
                        d={`M${left(a) + 2} ${BRACKET_Y - 6}V${BRACKET_Y}H${left(b) + SLOT - 2}V${BRACKET_Y - 6}`}
                        fill="none"
                        stroke={stroke}
                        strokeWidth={isLongest ? 2 : 1.5}
                      />
                    ))}
                    <text
                      x={(left(pieces[0][0]) + left(pieces[0][1]) + SLOT) / 2}
                      y={BRACKET_Y + 16}
                      textAnchor="middle"
                      dominantBaseline="central"
                      fontSize={14}
                      fill={isLongest ? 'var(--ink-2)' : 'var(--muted)'}
                    >
                      cluster of {run.length}
                    </text>
                  </g>
                );
              })}
          </svg>
        </div>

        <CounterRow>
          <Counter label="Probes this operation" value={state.probes} />
          <Counter label="Keys" value={state.count} />
          <Counter label="Tombstones" value={state.tombs} />
          <Counter label="Longest cluster" value={longest} />
        </CounterRow>
      </div>
    </Stage>
  );
}

export const probing = defineStructure<ProbeState>({
  id: 'hash-table-probing',
  name: 'Hash table: open addressing',
  aka: 'linear probing, closed hashing',
  summary: PROBING_SUMMARY,
  stats: [
    { label: 'Search, average', value: 'O(1)' },
    { label: 'Search, worst', value: 'O(m)' },
    { label: 'Probe step', value: '+1 slot' },
    { label: 'Keep load under', value: '0.7' },
  ],
  howItWorks: [
    'There are no chains: the keys sit in the array itself. key mod m gives a key\'s home slot. Here m is 10, so the home slot is the last digit.',
    'If the home slot is taken, try the next slot, then the next, wrapping round from the end to the start. Each slot looked at is called a probe.',
    'A search follows the same path and stops at the key or at the first empty slot. An empty slot means the key was never placed beyond it.',
    'Taken slots bunch up into runs called clusters. A key whose home falls anywhere in a cluster lands at its end and makes it longer, so big clusters grow faster. This is primary clustering.',
    'Delete cannot simply empty the slot: a search for a key that probed past it would stop there too soon. Delete leaves a tombstone instead, which searches step over and inserts can reuse. Try the "erase" operation to see what goes wrong without one.',
    'With the load factor (keys ÷ slots) under about 0.7, a search takes only a few probes on average. Real tables grow and rehash before they get fuller than that.',
  ],
  pseudocode: probingPseudocode,
  sources: probingSources,
  operations: [
    { name: 'insert', takesValue: true, min: 0 },
    { name: 'search', takesValue: true, min: 0 },
    { name: 'delete', takesValue: true, min: 0 },
    { name: 'erase', takesValue: true, min: 0 },
  ],
  defaultOps: 'insert 89, insert 18, insert 49, insert 58, insert 69, search 69, delete 49, search 69, insert 9',
  presets: [
    { label: 'Textbook: 89 18 49 58 69', ops: 'insert 89, insert 18, insert 49, insert 58, insert 69, search 69, delete 49, search 69, insert 9' },
    { label: 'Without tombstones', ops: 'insert 89, insert 18, insert 49, insert 58, insert 69, erase 49, search 69, insert 69' },
    { label: 'A cluster grows', ops: 'insert 42, insert 52, insert 43, insert 62, insert 44, insert 46, insert 45, search 72' },
    { label: 'Spread out', ops: 'insert 10, insert 21, insert 32, insert 43, insert 54, search 43, search 65' },
    { label: 'Full table', ops: 'insert 0, insert 11, insert 22, insert 33, insert 44, insert 55, insert 66, insert 77, insert 88, insert 99, insert 7, delete 44, insert 7' },
  ],
  empty: emptyProbe(),
  run: (ops) => runProbing(ops),
  View: ProbeView,
});
