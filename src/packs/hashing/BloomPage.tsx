// The Bloom filter page: a list of "add" and "check" operations, the bit
// array with an arrow from the item to each of its k bits, the hashes behind
// the arrows, and the chance of a false positive as the filter fills.
// The steps come from bloom.ts.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  Panel,
  PresetButton,
  SelectField,
  SimLayout,
  StepNote,
  Swatch,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { BLOOM_KS, BLOOM_SIZES, MAX_BLOOM_OPS, MAX_ITEM, falsePositiveRate, parseBloomOps, runBloom, type BloomStep } from './bloom';
import { bloomPseudocode, bloomSources } from './bloomCode';
import { bloomTrace } from './trace';

export const BLOOM_SUMMARY =
  'A row of bits that answers "have I seen this?" in a few steps and very little memory. It can wrongly say yes, but it never wrongly says no.';

const PRESETS = [
  { label: 'A false positive', m: '24', k: '3', ops: 'add cat, add dog, add owl, add fox, add emu, check dog, check bee, check ant' },
  { label: 'Never a false negative', m: '24', k: '3', ops: 'add 7, add 42, add owl, add 19, add kiwi, check 7, check 42, check owl, check 19, check kiwi' },
  {
    label: 'Too full',
    m: '16',
    k: '3',
    ops: 'add cat, add dog, add owl, add fox, add emu, add bee, add elk, add yak, check ant, check cow, check pig, check hen, check ram, check gnu',
  },
  { label: 'Same items, 32 bits', m: '32', k: '3', ops: 'add cat, add dog, add owl, add fox, add emu, check dog, check bee, check ant' },
  { label: 'One hash function', m: '24', k: '1', ops: 'add cat, add dog, add owl, add fox, add emu, check dog, check bee, check ant' },
];

const WORDS = ['cat', 'dog', 'owl', 'fox', 'emu', 'bee', 'ant', 'elk', 'yak', 'cow', 'pig', 'hen', 'ram', 'gnu', 'kiwi', 'lynx', '7', '42', '19', '88'];

const NO_STEPS: BloomStep[] = [];

// Sizes of the bit picture, in its own units.
const WIDTH = 620;
const PAD = 14;
const GAP = 5;
const ITEM_W = 150;
const ITEM_H = 44;
const BAND = 84; // the space between the item and a row of bits, crossed by the arrows

interface Layout {
  cell: number;
  height: number;
  itemY: number;
  /** Where bit b is drawn: the left edge and top of its square, and whether its row is above the item. */
  place: (bit: number) => { x: number; y: number; above: boolean };
}

/** Up to 16 bits sit in one row under the item. More are split into a row above it and a row below it. */
function layout(m: number): Layout {
  const twoRows = m > 16;
  const perRow = twoRows ? Math.ceil(m / 2) : m;
  const cell = Math.min(40, Math.floor((WIDTH - 2 * PAD - (perRow - 1) * GAP) / perRow));
  const rowWidth = perRow * cell + (perRow - 1) * GAP;
  const startX = (WIDTH - rowWidth) / 2;
  const label = 22; // room for the index numbers
  const itemY = twoRows ? label + cell + BAND : 10;
  const lowerY = itemY + ITEM_H + BAND;
  const height = lowerY + cell + label + 4;
  return {
    cell,
    height,
    itemY,
    place: (bit) => {
      const above = twoRows && bit < perRow;
      const column = twoRows && !above ? bit - perRow : bit;
      return { x: startX + column * (cell + GAP), y: above ? label : lowerY, above };
    },
  };
}

type ArrowTone = 'done' | 'plain' | 'compare' | 'danger';
const arrowColour: Record<ArrowTone, string> = { done: 'var(--done)', plain: 'var(--plain)', compare: 'var(--compare)', danger: 'var(--danger)' };

export function BitPicture({ step, m }: { step: BloomStep | undefined; m: number }) {
  const { cell, height, itemY, place } = layout(m);
  const bits = step?.bits ?? Array(m).fill(0);
  const hashes = step?.hashes ?? [];
  const verdict = step?.verdict;
  const touched = new Set(hashes.map((hash) => hash.bit));
  const latest = hashes[hashes.length - 1];
  const itemX = WIDTH / 2;
  const itemText = step?.item ? `${step.name} ${step.item}` : 'no item yet';
  // Wide enough for the longest item: "check " and twelve letters.
  const itemW = Math.max(ITEM_W, itemText.length * 11 + 32);
  const itemStroke = verdict === 'false-positive' ? 'var(--danger)' : verdict === 'right' ? 'var(--done)' : step ? 'var(--compare)' : 'var(--line-strong)';

  const tone = (kind: BloomStep['hashes'][number]['kind']): ArrowTone => {
    if (verdict === 'false-positive') return 'danger';
    if (verdict === 'right') return 'done';
    if (kind === 'set') return 'done';
    if (kind === 'already') return 'plain';
    return 'compare';
  };

  const label = `A Bloom filter of ${m} bits. Bits that are 1: ${bits.flatMap((bit, i) => (bit ? [i] : [])).join(', ') || 'none'}.${
    step?.item ? ` ${step.name === 'add' ? 'Adding' : 'Checking'} ${step.item}: ${hashes.map((hash) => `h${hash.i} gives bit ${hash.bit}`).join(', ')}.` : ''
  }`;

  return (
    <div className="stage-grid scroll-thin min-w-0 overflow-x-auto rounded-xl border border-line px-3 py-4">
      {/* Never drawn narrower than 93% of its own width, so its smallest text stays at least 12px. */}
      <svg viewBox={`0 0 ${WIDTH} ${height}`} className="mx-auto block w-full max-w-5xl" style={{ minWidth: Math.round(WIDTH * 0.93) }} role="img" aria-label={label}>
        {/* The arrows first, so the bits and the item sit on top of them. */}
        {hashes.map((hash, j) => {
          const target = place(hash.bit);
          const startX = itemX + (j - (hashes.length - 1) / 2) * 30;
          const startY = target.above ? itemY : itemY + ITEM_H;
          const endX = target.x + cell / 2;
          const endY = target.above ? target.y + cell + 6 : target.y - 6;
          const midY = (startY + endY) / 2;
          const colour = arrowColour[tone(hash.kind)];
          const heavy = hash === latest;
          // The arrowhead, drawn by hand so that no marker ids are needed.
          const dir = target.above ? -1 : 1;
          return (
            <g key={`${hash.i}`}>
              <path d={`M${startX} ${startY}C${startX} ${midY} ${endX} ${midY} ${endX} ${endY}`} fill="none" stroke={colour} strokeWidth={heavy ? 3 : 2} />
              <path d={`M${endX - 6} ${endY - dir * 9}L${endX} ${endY}L${endX + 6} ${endY - dir * 9}`} fill="none" stroke={colour} strokeWidth={heavy ? 3 : 2} strokeLinejoin="round" />
              <text
                x={startX + (endX - startX) * 0.22 + (endX >= startX ? 8 : -8)}
                y={startY + (endY - startY) * 0.28}
                textAnchor={endX >= startX ? 'start' : 'end'}
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontSize={14}
                fontWeight={600}
                fill="var(--ink-2)"
              >
                h{hash.i}
              </text>
            </g>
          );
        })}

        {/* The item being added or checked. */}
        <rect x={itemX - itemW / 2} y={itemY} width={itemW} height={ITEM_H} rx={6} fill="var(--raised)" stroke={itemStroke} strokeWidth={2} style={{ transition: 'stroke 0.2s' }} />
        <text x={itemX} y={itemY + ITEM_H / 2} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={18} fontWeight={700} fill={step ? 'var(--ink)' : 'var(--muted)'}>
          {itemText}
        </text>

        {bits.map((bit, i) => {
          const { x, y, above } = place(i);
          const mine = touched.has(i);
          // Green only for a bit this add turned from 0 to 1. A bit that was 1 already stays blue, outlined as looked at.
          const justSet = step?.name === 'add' && hashes.some((hash) => hash.bit === i && hash.kind === 'set');
          const fill = justSet ? 'var(--done)' : bit ? 'var(--plain)' : 'var(--surface)';
          const thick = mine && !justSet;
          const stroke = thick
            ? step?.name === 'check' && verdict === 'false-positive'
              ? 'var(--danger)'
              : step?.name === 'check' && verdict === 'right'
                ? 'var(--done)'
                : 'var(--compare)'
            : bit
              ? fill
              : 'var(--line-strong)';
          return (
            <g key={i}>
              <rect
                x={x + (thick ? 1.5 : 0.75)}
                y={y + (thick ? 1.5 : 0.75)}
                width={cell - (thick ? 3 : 1.5)}
                height={cell - (thick ? 3 : 1.5)}
                rx={4}
                fill={fill}
                stroke={stroke}
                strokeWidth={thick ? 3 : 1.5}
                style={{ transition: 'fill 0.2s, stroke 0.2s' }}
              />
              <text x={x + cell / 2} y={y + cell / 2} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={16} fontWeight={700} fill={bit || justSet ? 'var(--on-signal)' : 'var(--muted)'}>
                {bit}
              </text>
              <text x={x + cell / 2} y={above ? y - 10 : y + cell + 13} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
                {i}
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

// The chart of the false-positive estimate, in its own units.
const CHART_W = 340;
const CHART_H = 200;
const AXIS_L = 44;
const AXIS_B = 34;
const MAX_N = 16;

function RateChart({ n, m, k }: { n: number; m: number; k: number }) {
  const x = (items: number) => AXIS_L + (items / MAX_N) * (CHART_W - AXIS_L - 12);
  const y = (rate: number) => 10 + (1 - rate) * (CHART_H - AXIS_B - 10);
  const points = Array.from({ length: MAX_N * 4 + 1 }, (_, i) => i / 4).map((items) => `${x(items)},${y(falsePositiveRate(items, k, m))}`);
  const shown = Math.min(n, MAX_N);
  const rate = falsePositiveRate(n, k, m);
  return (
    <svg
      viewBox={`0 0 ${CHART_W} ${CHART_H}`}
      className="block w-full max-w-md"
      style={{ minWidth: 316 }}
      role="img"
      aria-label={`The estimated chance of a false positive rises as items are added. With ${m} bits and ${k} hash function${k === 1 ? '' : 's'}, after ${n} items it is about ${Math.round(rate * 100)} percent.`}
    >
      {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
        <g key={tick}>
          <line x1={AXIS_L} x2={CHART_W - 12} y1={y(tick)} y2={y(tick)} stroke="var(--line)" strokeWidth={1} />
          <text x={AXIS_L - 6} y={y(tick)} textAnchor="end" dominantBaseline="central" fontSize={13} fill="var(--muted)">
            {tick * 100}%
          </text>
        </g>
      ))}
      {[0, 4, 8, 12, 16].map((tick) => (
        <text key={tick} x={x(tick)} y={CHART_H - AXIS_B + 14} textAnchor="middle" dominantBaseline="central" fontSize={13} fill="var(--muted)">
          {tick}
        </text>
      ))}
      <text x={(AXIS_L + CHART_W) / 2} y={CHART_H - 6} textAnchor="middle" fontSize={13} fill="var(--ink-2)">
        different items added
      </text>
      <polyline points={points.join(' ')} fill="none" stroke="var(--ink-2)" strokeWidth={2} />
      <line x1={x(shown)} x2={x(shown)} y1={y(0)} y2={y(falsePositiveRate(shown, k, m))} stroke="var(--compare)" strokeWidth={1.5} strokeDasharray="4 3" />
      <rect x={x(shown) - 6} y={y(falsePositiveRate(shown, k, m)) - 6} width={12} height={12} rx={2} fill="var(--compare)" stroke="var(--surface)" strokeWidth={2} style={{ transition: 'x 0.3s, y 0.3s' }} />
    </svg>
  );
}

export function BloomPage() {
  const [text, setText] = useState(PRESETS[0].ops);
  const [mText, setM] = useState(PRESETS[0].m);
  const [kText, setK] = useState(PRESETS[0].k);
  const m = Number(mText);
  const k = Number(kText);

  const parsed = useMemo(() => parseBloomOps(text), [text]);
  const trace = useMemo(() => (parsed.ops ? runBloom(parsed.ops, m, k) : undefined), [parsed.ops, m, k]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps in the shared trace shape, for the text version of the steps.
  const log = useMemo(() => (parsed.ops && trace && trace.steps.length > 0 ? bloomTrace(parsed.ops, trace) : undefined), [parsed.ops, trace]);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;

  // The newest answer of each check so far.
  const answers = new Map<number, BloomStep>();
  for (const step of steps.slice(0, player.step)) if (step.verdict) answers.set(step.op, step);

  const ones = current ? current.bits.filter(Boolean).length : 0;
  const n = current?.added.length ?? 0;
  const append = (operation: string) => setText((old) => (old.trim() ? `${old.trim().replace(/,$/, '')}, ${operation}` : operation));
  const randomWord = () => WORDS[Math.floor(Math.random() * WORDS.length)];

  return (
    <>
      <PageHeader
        tags={['Data structures', 'Hashing and sets']}
        title="Bloom filter"
        summary={BLOOM_SUMMARY}
        stats={[
          { label: 'Add and check', value: 'O(k)' },
          { label: 'Memory', value: 'm bits' },
          { label: 'False negatives', value: 'never' },
          { label: 'For 1% false positives', value: '~10 bits an item' },
          { label: 'Invented', value: '1970, Bloom' },
        ]}
      />

      <Card title="Operations">
        <div className="grid gap-x-8 gap-y-5 lg:grid-cols-[minmax(0,1fr)_auto]">
          <label className="block min-w-0">
            <span className="mb-1.5 block text-sm font-medium text-ink">Operations to carry out, in order</span>
            <textarea
              value={text}
              onChange={(event) => setText(event.target.value)}
              rows={2}
              spellCheck={false}
              autoComplete="off"
              className="w-full rounded-lg border border-line-strong bg-sunken p-3 font-mono text-sm text-ink"
            />
            <span className="mt-1 block text-sm text-muted">
              "add" or "check", then a word or a number of up to {MAX_ITEM} letters or digits. Up to {MAX_BLOOM_OPS} operations, separated by commas.
            </span>
          </label>
          <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
            <SelectField label="Bits (m)" value={mText} onChange={setM} options={BLOOM_SIZES.map((size) => ({ id: String(size), label: `${size} bits` }))} />
            <SelectField label="Hash functions (k)" value={kText} onChange={setK} options={BLOOM_KS.map((count) => ({ id: String(count), label: String(count) }))} />
          </div>
        </div>
        {parsed.error && <ErrorNote>{parsed.error}</ErrorNote>}

        <div className="mt-5 flex flex-wrap gap-x-10 gap-y-4 border-t border-line pt-5">
          <div>
            <span className="mb-2 block text-sm font-medium text-ink">Add an operation</span>
            <div className="flex flex-wrap gap-2">
              <PresetButton onClick={() => append(`add ${randomWord()}`)}>+ add</PresetButton>
              <PresetButton onClick={() => append(`check ${randomWord()}`)}>+ check</PresetButton>
              <PresetButton onClick={() => setText('')}>Clear</PresetButton>
            </div>
          </div>
          <div>
            <span className="mb-2 block text-sm font-medium text-ink">Try an example</span>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <PresetButton
                  key={preset.label}
                  onClick={() => {
                    setText(preset.ops);
                    setM(preset.m);
                    setK(preset.k);
                  }}
                >
                  {preset.label}
                </PresetButton>
              ))}
            </div>
          </div>
        </div>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Bit is 1</Swatch>
            <Swatch className="bg-done">Set by this add, or a right answer</Swatch>
            <Swatch className="bg-compare">Being looked at</Swatch>
            <Swatch className="bg-danger">False positive</Swatch>
          </Legend>
        }
      >
        {parsed.ops && trace ? (
          <div role="region" aria-label="Bloom filter, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={bloomSources} pseudocode={bloomPseudocode} line={current ? current.line : -1} />}>
              <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {parsed.ops.map((op, index) => (
                  <li
                    key={index}
                    aria-current={current?.op === index ? 'step' : undefined}
                    className={cx(
                      'rounded-md border px-2 py-0.5 font-mono text-sm transition-colors',
                      current?.op === index
                        ? 'border-accent bg-accent font-semibold text-on-accent'
                        : current && index < current.op
                          ? 'border-line bg-raised text-ink-2'
                          : 'border-line text-muted',
                    )}
                  >
                    {op.name} {op.item}
                  </li>
                ))}
              </ol>

              <BitPicture step={current} m={m} />

              <StepNote error={current?.verdict === 'false-positive'}>
                {current ? current.note : `Press play to add and check the items one hash at a time. The filter has ${m} bits, all 0, and ${k} hash function${k === 1 ? '' : 's'}.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Bits that are 1" value={`${ones} of ${m}`} />
                <Counter label="Different items added" value={n} />
                <Counter label="False positives" value={current?.falsePositives ?? 0} />
                <Counter label="False negatives" value="0" />
              </CounterRow>

              <div className="@container">
                <div className="grid gap-4 @2xl:grid-cols-2">
                  <Panel title={current?.item ? `Hashes of ${current.item}` : 'Hashes'} hint={`mod ${m}`}>
                    {current && current.hashes.length > 0 ? (
                      <ul className="m-0 list-none space-y-1 p-0 font-mono text-sm text-ink">
                        {current.hashes.map((hash) => (
                          <li key={hash.i}>
                            h{hash.i}({current.item}) = {hash.value}, mod {m} = <span className="font-semibold">{hash.bit}</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <p className="m-0 text-sm text-muted">Each hash function turns the item into a big number. Its remainder after dividing by {m} picks a bit.</p>
                    )}
                  </Panel>
                  <Panel title="Chance of a false positive" hint={`about ${Math.round(falsePositiveRate(n, k, m) * 100)}% now`}>
                    <div className="scroll-thin overflow-x-auto">
                      <RateChart n={n} m={m} k={k} />
                    </div>
                  </Panel>
                </div>
              </div>

              <Panel title="Answers so far" hint="checked against the items really added">
                {answers.size === 0 ? (
                  <p className="m-0 text-sm text-muted">No item has been checked yet.</p>
                ) : (
                  <ul className="m-0 flex list-none flex-wrap gap-x-6 gap-y-1.5 p-0 text-sm text-ink">
                    {[...answers.values()].map((answer) => (
                      <li key={answer.op} className="flex items-center gap-2">
                        <span
                          aria-hidden="true"
                          className={cx('h-3 w-3 rounded-sm', answer.verdict === 'false-positive' ? 'bg-danger' : answer.verdict === 'right' ? 'bg-done' : 'bg-compare')}
                        />
                        <span className="font-mono">{answer.item}</span>
                        <span className="text-ink-2">
                          {answer.verdict === 'definitely-not' ? 'definitely not' : answer.verdict === 'right' ? 'might contain, and it was added' : 'might contain, but never added'}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </Panel>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the operations above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'A Bloom filter is a row of m bits, all 0 at the start, and k hash functions. A hash function turns an item into a big number; its remainder after dividing by m picks one bit.',
          'To add an item, work out its k bits and set each one to 1. The item itself is not stored, which is why the filter is so small.',
          'To check an item, look at the same k bits. If any of them is 0, the item was never added: adding it would have set that bit. This answer is always right.',
          'If all k bits are 1, the item might have been added, or other items might have set those bits between them. That second case is a false positive.',
          'There are never false negatives: nothing ever turns a bit back to 0, so an added item always finds its bits set.',
          'The more items, the more bits are 1 and the more false positives. More bits lower the rate; the best number of hash functions is about (m ÷ n) × 0.7.',
          'Databases and web browsers use Bloom filters to skip slow lookups: if the filter says no, there is no need to look on disk or ask a server.',
        ]}
      />
    </>
  );
}
