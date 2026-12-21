// The activity selection page: activities as bars on a timeline, sorted by
// finish time, each one taken or skipped against the time the last chosen
// one ends. A second card compares three greedy rules on the same input.

import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, SimLayout, StepNote, Swatch, TextField } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { MAX_ACTIVITIES, MAX_TIME, activityPseudocode, greedyBy, makeActivities, runActivity, type Activity, type ActivityState, type ActivityStep, type Rule } from './activity';
import { activitySources } from './activityCode';
import { parsePairs } from './parse';
import { Board, PresetRow, SvgTag, list } from './parts';
import { activityTrace } from './trace';

export const ACTIVITY_SUMMARY =
  'Fit as many activities as possible into one room, none overlapping. Sorting by finish time and taking each one that fits gives the most, every time.';

export const PRESETS = [
  { label: 'Textbook: eleven activities', text: '3-9, 1-4, 12-16, 0-6, 5-7, 8-11, 3-5, 6-10, 2-14, 8-12, 5-9' },
  { label: 'Shortest first does worse', text: '0-5, 4-7, 6-11, 10-13, 12-17' },
  { label: 'Earliest start does worse', text: '0-12, 1-3, 4-6, 7-9, 10-11, 13-15' },
  { label: 'Ends that touch', text: '0-2, 2-4, 4-6, 6-8, 1-7, 3-5' },
  { label: 'All overlap', text: '0-10, 1-9, 2-8, 3-7' },
];

const NO_STEPS: ActivityStep[] = [];
const GLIDE = { duration: 0.45, ease: 'easeInOut' } as const;

const ROW = 40;
const LEFT = 44;
const TOP = 46;
const WIDTH = 920;

const barFill: Record<ActivityState, string> = {
  wait: 'var(--plain)',
  chosen: 'var(--done)',
  skipped: 'var(--swap)',
};

const stateWord: Record<ActivityState, string> = { wait: 'waiting', chosen: 'chosen', skipped: 'skipped' };

/** The time axis along the top, with a tick at every hour. */
function Axis({ end, x, bottom }: { end: number; x: (t: number) => number; bottom: number }) {
  return (
    <g>
      {Array.from({ length: end + 1 }, (_, t) => (
        <g key={t}>
          <line x1={x(t)} y1={TOP - 8} x2={x(t)} y2={bottom} stroke="var(--line)" strokeWidth={1} />
          <text x={x(t)} y={TOP - 16} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
            {t}
          </text>
        </g>
      ))}
    </g>
  );
}

/** Every activity on its own row, in the order of this step, and the chosen ones together on the bottom row. */
function Timeline({ activities, step }: { activities: Activity[]; step: ActivityStep | undefined }) {
  const order = step?.order ?? activities.map((_, i) => i);
  const end = Math.max(10, ...activities.map((a) => a.finish));
  const x = (t: number) => LEFT + (t / end) * (WIDTH - LEFT - 16);
  const chosenRow = TOP + activities.length * ROW + 18;
  const height = chosenRow + ROW + 12;
  const state = step?.state ?? activities.map((): ActivityState => 'wait');
  const chosen = activities.map((_, i) => i).filter((i) => state[i] === 'chosen');
  const label = `${activities.length} activities on a timeline from 0 to ${end}. ${chosen.length} chosen so far${chosen.length ? `: ${list(chosen.map((i) => activities[i].name))}` : ''}.`;

  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} className="block w-full min-w-[40rem]" role="img" aria-label={label}>
      <Axis end={end} x={x} bottom={chosenRow + ROW - 6} />
      <line x1={LEFT - 36} y1={chosenRow - 9} x2={WIDTH - 8} y2={chosenRow - 9} stroke="var(--line-strong)" strokeWidth={1} />
      <text x={LEFT - 36} y={chosenRow + ROW / 2 - 4} dominantBaseline="central" fontFamily="var(--font-sans)" fontSize={13} fill="var(--muted)">
        Taken
      </text>

      {activities.map((a, i) => {
        const row = order.indexOf(i);
        const s = state[i];
        const now = step?.current === i;
        const y = TOP + row * ROW;
        return (
          <motion.g key={a.name} initial={false} animate={{ y }} transition={GLIDE}>
            <text x={LEFT - 14} y={ROW / 2 - 4} textAnchor="end" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={16} fontWeight={700} fill="var(--ink)">
              {a.name}
            </text>
            <rect
              x={x(a.start)}
              y={2}
              width={x(a.finish) - x(a.start)}
              height={ROW - 12}
              rx={4}
              fill={barFill[s]}
              fillOpacity={s === 'skipped' ? 0.35 : s === 'wait' ? 0.3 : 1}
              stroke={now ? 'var(--compare)' : barFill[s]}
              strokeWidth={now ? 4 : 1.5}
              strokeDasharray={s === 'skipped' && !now ? '5 4' : undefined}
              style={{ transition: 'fill 0.2s, stroke 0.2s, fill-opacity 0.2s' }}
            >
              <title>{`${a.name}: ${a.start} to ${a.finish}, ${stateWord[s]}`}</title>
            </rect>
            <text
              x={(x(a.start) + x(a.finish)) / 2}
              y={ROW / 2 - 4}
              textAnchor="middle"
              dominantBaseline="central"
              fontFamily="var(--font-mono)"
              fontSize={13}
              fontWeight={600}
              fill={s === 'chosen' ? 'var(--on-signal)' : 'var(--ink)'}
            >
              {`${a.start}-${a.finish}`}
            </text>
            {s !== 'wait' && (
              <text x={x(a.finish) + 8} y={ROW / 2 - 4} dominantBaseline="central" fontFamily="var(--font-sans)" fontSize={13} fill="var(--muted)">
                {stateWord[s]}
              </text>
            )}
          </motion.g>
        );
      })}

      {chosen.map((i) => {
        const a = activities[i];
        return (
          <g key={`taken-${a.name}`}>
            <rect x={x(a.start)} y={chosenRow} width={x(a.finish) - x(a.start)} height={ROW - 12} rx={4} fill="var(--done)" stroke="var(--surface)" strokeWidth={1.5} />
            <text x={(x(a.start) + x(a.finish)) / 2} y={chosenRow + ROW / 2 - 6} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={15} fontWeight={700} fill="var(--on-signal)">
              {a.name}
            </text>
          </g>
        );
      })}

      {step?.last !== undefined && (
        <g>
          <line x1={x(step.last)} y1={TOP - 6} x2={x(step.last)} y2={chosenRow + ROW - 6} stroke="var(--accent)" strokeWidth={2.5} strokeDasharray="6 4" style={{ transition: 'all 0.3s' }} />
          <SvgTag x={x(step.last)} y={chosenRow + ROW + 2} text={`last = ${step.last}`} />
        </g>
      )}
    </svg>
  );
}

/** One rule's choice, drawn as the taken activities on a single line. */
function RuleLane({ activities, taken }: { activities: Activity[]; taken: number[] }) {
  const end = Math.max(10, ...activities.map((a) => a.finish));
  const width = 600;
  const x = (t: number) => 8 + (t / end) * (width - 16);
  return (
    <svg viewBox={`0 0 ${width} 56`} className="block w-full" role="img" aria-label={`Taken: ${list(taken.map((i) => activities[i].name))}.`}>
      <line x1={8} y1={44} x2={width - 8} y2={44} stroke="var(--line-strong)" strokeWidth={1} />
      {[0, end].map((t) => (
        <text key={t} x={x(t)} y={55} textAnchor={t === 0 ? 'start' : 'end'} fontFamily="var(--font-mono)" fontSize={12} fill="var(--muted)">
          {t}
        </text>
      ))}
      {taken.map((i) => {
        const a = activities[i];
        return (
          <g key={a.name}>
            <rect x={x(a.start)} y={6} width={x(a.finish) - x(a.start)} height={32} rx={4} fill="var(--done)" stroke="var(--surface)" strokeWidth={1.5} />
            <text x={(x(a.start) + x(a.finish)) / 2} y={22} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={14} fontWeight={700} fill="var(--on-signal)">
              {a.name}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

const RULES: { id: Rule; title: string; hint: string }[] = [
  { id: 'finish', title: 'Earliest finish first', hint: 'The rule this page uses.' },
  { id: 'shortest', title: 'Shortest first', hint: 'A short activity can still sit across two others.' },
  { id: 'start', title: 'Earliest start first', hint: 'One long early activity can block everything.' },
];

export function ActivityPage() {
  const [text, setText] = useState(PRESETS[0].text);
  const parsed = useMemo(() => parsePairs(text, 'activities', { min: 0, max: MAX_TIME, most: MAX_ACTIVITIES, separator: '-', example: '1-4, 3-5' }), [text]);
  const made = useMemo(() => (parsed.value ? makeActivities(parsed.value) : undefined), [parsed.value]);
  const error = parsed.error ?? made?.error;
  const activities = made?.activities;
  const trace = useMemo(() => (activities ? runActivity(activities) : undefined), [activities]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? activityTrace(trace) : undefined), [trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const state = current?.state ?? [];
  const chosenCount = state.filter((s) => s === 'chosen').length;
  const skippedCount = state.filter((s) => s === 'skipped').length;
  const results = useMemo(() => (activities ? RULES.map((rule) => ({ ...rule, taken: greedyBy(activities, rule.id) })) : []), [activities]);
  const best = Math.max(0, ...results.map((r) => r.taken.length));

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Greedy']}
        title="Activity selection"
        aka="interval scheduling"
        summary={ACTIVITY_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(n log n)' },
          { label: 'After sorting', value: 'one pass' },
          { label: 'Greedy choice', value: 'earliest finish' },
          { label: 'Result', value: 'most activities' },
          { label: 'Best = average = worst (n activities)', value: 'O(n log n)' },
          { label: 'Extra space', value: 'O(n)' },
        ]}
      />

      <Card title="Activities">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Start and finish times"
            value={text}
            onChange={setText}
            tone="plain"
            className="flex-1 basis-96"
            help={`Write each activity as start-finish, for example 1-4, separated by commas. Times 0 to ${MAX_TIME}, up to ${MAX_ACTIVITIES} activities, named A, B, C ... in order.`}
          />
          <PresetRow presets={PRESETS} onPick={(preset) => setText(preset.text)} />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain-soft border border-plain">Waiting</Swatch>
            <Swatch className="bg-compare">Deciding now</Swatch>
            <Swatch className="bg-done">Chosen</Swatch>
            <Swatch className="bg-danger-soft border border-dashed border-danger">Skipped: overlaps</Swatch>
            <Swatch className="bg-accent">Room free from</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Activity selection, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={activitySources} pseudocode={activityPseudocode} line={current ? current.line : -1} />}>
              <Board caption="Each row is one activity, a bar from its start to its finish. The dashed line marks when the room becomes free: the finish of the last activity chosen. The bottom row collects the chosen activities.">
                <Timeline activities={trace.activities} step={current} />
              </Board>
              <StepNote>{current ? current.note : 'Press play to sort the activities by when they finish, then take every one that starts after the last one taken has ended.'}</StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Activities" value={trace.activities.length} />
                <Counter label="Chosen" value={chosenCount} />
                <Counter label="Skipped" value={skippedCount} />
                <Counter label="Room free from" value={current?.last ?? '?'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the activities above to see the steps.</p>
        )}
      </Card>

      {activities && (
        <Card title="Why sort by finish time?" subtitle="Three greedy rules on the same activities. Each takes, in its own order, every activity that overlaps nothing taken so far.">
          <div className="grid gap-4 lg:grid-cols-3">
            {results.map((result) => (
              <Panel key={result.id} title={result.title} hint={`${result.taken.length} taken${result.taken.length < best ? ', fewer' : ''}`}>
                <RuleLane activities={activities} taken={result.taken} />
                <p className="m-0 mt-2 text-sm text-muted">{result.hint}</p>
              </Panel>
            ))}
          </div>
          <p className="m-0 mt-4 max-w-[72ch] text-base text-ink-2">
            {results.every((r) => r.taken.length === best)
              ? 'Here all three rules happen to fit the same number. Try the presets "Shortest first does worse" and "Earliest start does worse" to see the other two fail.'
              : `Earliest finish fits ${best}. ${results
                  .filter((r) => r.taken.length < best)
                  .map((r) => `${r.title} fits only ${r.taken.length}`)
                  .join(', and ')}. Finishing first is the only rule of the three that is always best: whatever the best plan does first, swapping in the activity that ends soonest never makes room for fewer.`}
          </p>
        </Card>
      )}

      <HowItWorks
        steps={[
          'Many activities want one room, and two cannot use it at the same time. The goal is to fit in as many as possible, not to fill the most hours.',
          'Sort the activities by finish time, earliest first.',
          'Keep "last", the time the room becomes free. It starts at 0.',
          'Go through the sorted list. If an activity starts at or after "last", take it and move "last" to its finish. Otherwise it overlaps, so skip it.',
          'Why it works: the activity that ends first leaves the most time for everything after it. Any best plan can swap its first activity for this one and lose nothing.',
          'Sorting takes O(n log n) time and the pass takes O(n), so the whole thing is O(n log n).',
        ]}
      />
    </>
  );
}
