// The job scheduling page: a row of time slots along the top, and under it
// one row per job showing the slots it may use (up to its deadline). Jobs
// are taken by profit, and each drops into the latest free slot it can use.

import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, SimLayout, StepNote, Swatch, TextField } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { MAX_DEADLINE, MAX_JOBS, MAX_PROFIT, bestProfit, jobsPseudocode, nameJobs, runJobs, type JobState, type JobStep, type JobTrace } from './jobs';
import { jobsSources } from './jobsCode';
import { parseNumbers } from './parse';
import { Board, PresetRow, SvgTag } from './parts';
import { jobsTrace } from './trace';

export const JOBS_SUMMARY =
  'Each job takes one time slot and pays only if done by its deadline. Take jobs from the best paid down, each in the latest free slot before its deadline.';

export const PRESETS = [
  { label: 'Seven jobs', deadlines: '2, 1, 2, 1, 3, 4, 3', profits: '100, 19, 27, 25, 15, 40, 35' },
  { label: 'Textbook: five jobs', deadlines: '2, 1, 2, 1, 3', profits: '100, 19, 27, 25, 15' },
  { label: 'Everyone wants slot 1', deadlines: '1, 1, 1, 1', profits: '20, 50, 10, 40' },
  { label: 'Room for all', deadlines: '4, 3, 2, 1', profits: '10, 20, 30, 40' },
  { label: 'Latest slot matters', deadlines: '3, 1, 3, 2', profits: '50, 40, 30, 20' },
];

const NO_STEPS: JobStep[] = [];
const GLIDE = { duration: 0.45, ease: 'easeInOut' } as const;

const WIDTH = 900;
const LEFT = 150;
const SLOT_TOP = 40;
const SLOT_H = 56;
const ROW = 44;

const stateWord: Record<JobState, string> = { wait: 'waiting', placed: 'placed', skipped: 'skipped' };

function Picture({ trace, step }: { trace: JobTrace; step: JobStep | undefined }) {
  const { jobs } = trace;
  const latest = Math.max(...jobs.map((job) => job.deadline));
  const cell = Math.min(96, (WIDTH - LEFT - 20) / latest);
  const x = (t: number) => LEFT + (t - 1) * cell;
  const order = step?.order ?? jobs.map((_, i) => i);
  const slots = step?.slots ?? [];
  const state = step?.state ?? jobs.map((): JobState => 'wait');
  const rowsTop = SLOT_TOP + SLOT_H + 30;
  const height = rowsTop + jobs.length * ROW + 10;
  const label = slots.length
    ? `Slots 1 to ${latest}: ${slots
        .slice(1)
        .map((j, t) => `slot ${t + 1} ${j === -1 ? 'free' : `holds ${jobs[j].name}`}`)
        .join(', ')}.`
    : `${jobs.length} jobs with deadlines up to ${latest}. No slots made yet.`;

  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} className="block w-full min-w-[40rem]" role="img" aria-label={label}>
      <text x={LEFT - 16} y={SLOT_TOP + SLOT_H / 2} textAnchor="end" dominantBaseline="central" fontFamily="var(--font-sans)" fontSize={15} fontWeight={600} fill="var(--ink)">
        Time slots
      </text>
      {Array.from({ length: latest }, (_, k) => {
        const t = k + 1;
        const made = slots.length > 0;
        const holder = made ? slots[t] : -1;
        const looking = step?.looking === t;
        return (
          <g key={t}>
            <text x={x(t) + cell / 2} y={SLOT_TOP - 12} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
              {`slot ${t}`}
            </text>
            <rect
              x={x(t) + 3}
              y={SLOT_TOP}
              width={cell - 6}
              height={SLOT_H}
              rx={4}
              fill={holder >= 0 ? 'var(--done)' : 'var(--surface)'}
              stroke={looking ? 'var(--compare)' : made ? 'var(--line-strong)' : 'var(--line)'}
              strokeWidth={looking ? 4 : 1.5}
              strokeDasharray={made ? undefined : '5 4'}
              style={{ transition: 'fill 0.2s, stroke 0.2s' }}
            />
            {holder >= 0 && (
              <>
                <text x={x(t) + cell / 2} y={SLOT_TOP + SLOT_H / 2 - 9} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={18} fontWeight={700} fill="var(--on-signal)">
                  {jobs[holder].name}
                </text>
                <text x={x(t) + cell / 2} y={SLOT_TOP + SLOT_H / 2 + 12} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fill="var(--on-signal)">
                  {`+${jobs[holder].profit}`}
                </text>
              </>
            )}
            {made && holder < 0 && (
              <text x={x(t) + cell / 2} y={SLOT_TOP + SLOT_H / 2} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-sans)" fontSize={13} fill="var(--muted)">
                free
              </text>
            )}
            <line x1={x(t) + cell / 2} y1={SLOT_TOP + SLOT_H + 4} x2={x(t) + cell / 2} y2={height - 6} stroke="var(--line)" strokeWidth={1} strokeDasharray="2 5" />
          </g>
        );
      })}
      <text x={LEFT - 16} y={rowsTop - 14} textAnchor="end" fontFamily="var(--font-sans)" fontSize={13} fill="var(--muted)">
        job, profit
      </text>
      <text x={LEFT} y={rowsTop - 14} fontFamily="var(--font-sans)" fontSize={13} fill="var(--muted)">
        slots it can use, up to its deadline
      </text>

      {jobs.map((job, i) => {
        const row = order.indexOf(i);
        const s = state[i];
        const now = step?.current === i;
        const where = slots.indexOf(i);
        return (
          <motion.g key={job.name} initial={false} animate={{ y: rowsTop + row * ROW }} transition={GLIDE}>
            {now && <SvgTag x={8} y={ROW / 2 - 3} text="now" anchor="start" />}
            <text x={LEFT - 66} y={ROW / 2 - 3} textAnchor="end" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={17} fontWeight={700} fill="var(--ink)">
              {job.name}
            </text>
            <text x={LEFT - 16} y={ROW / 2 - 3} textAnchor="end" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={15} fill="var(--ink-2)">
              {job.profit}
            </text>
            <rect
              x={x(1) + 3}
              y={4}
              width={job.deadline * cell - 6}
              height={ROW - 14}
              rx={4}
              fill={s === 'skipped' ? 'var(--danger)' : 'var(--plain)'}
              fillOpacity={0.22}
              stroke={now ? 'var(--compare)' : s === 'skipped' ? 'var(--danger)' : 'var(--plain)'}
              strokeWidth={now ? 3 : 1.5}
              strokeDasharray={s === 'skipped' ? '5 4' : undefined}
              style={{ transition: 'stroke 0.2s, fill 0.2s' }}
            >
              <title>{`${job.name}: deadline ${job.deadline}, profit ${job.profit}, ${stateWord[s]}`}</title>
            </rect>
            {now && step?.looking !== undefined && where !== step.looking && (
              <rect x={x(step.looking) + 6} y={7} width={cell - 12} height={ROW - 20} rx={3} fill="var(--compare)" />
            )}
            {where > 0 && (
              <>
                <rect x={x(where) + 6} y={7} width={cell - 12} height={ROW - 20} rx={3} fill="var(--done)" />
                <text x={x(where) + cell / 2} y={ROW / 2 - 3} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={14} fontWeight={700} fill="var(--on-signal)">
                  {job.name}
                </text>
              </>
            )}
            <text x={x(job.deadline + 1) + 4} y={ROW / 2 - 3} dominantBaseline="central" fontFamily="var(--font-sans)" fontSize={13} fill="var(--muted)">
              {`by ${job.deadline}${s === 'wait' ? '' : `, ${stateWord[s]}`}`}
            </text>
          </motion.g>
        );
      })}
    </svg>
  );
}

export function JobsPage() {
  const [deadlinesText, setDeadlinesText] = useState(PRESETS[0].deadlines);
  const [profitsText, setProfitsText] = useState(PRESETS[0].profits);
  const deadlines = useMemo(() => parseNumbers(deadlinesText, 'deadlines', { min: 1, max: MAX_DEADLINE, most: MAX_JOBS }), [deadlinesText]);
  const profits = useMemo(() => parseNumbers(profitsText, 'profits', { min: 1, max: MAX_PROFIT, most: MAX_JOBS }), [profitsText]);
  const mismatch =
    deadlines.value && profits.value && deadlines.value.length !== profits.value.length
      ? `There are ${deadlines.value.length} deadlines but ${profits.value.length} profits. Give every job one of each.`
      : undefined;
  const error = deadlines.error ?? profits.error ?? mismatch;
  const jobs = useMemo(() => (deadlines.value && profits.value && !mismatch ? nameJobs(deadlines.value, profits.value) : undefined), [deadlines.value, profits.value, mismatch]);
  const trace = useMemo(() => (jobs ? runJobs(jobs) : undefined), [jobs]);
  const best = useMemo(() => (jobs ? bestProfit(jobs) : 0), [jobs]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? jobsTrace(trace) : undefined), [trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const placed = current?.state.filter((s) => s === 'placed').length ?? 0;
  const skipped = current?.state.filter((s) => s === 'skipped').length ?? 0;
  const finished = steps.length > 0 && player.step === steps.length;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Greedy']}
        title="Job scheduling with deadlines"
        aka="job sequencing"
        summary={JOBS_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(n log n + n × d)' },
          { label: 'Greedy choice', value: 'most profit' },
          { label: 'Each job', value: 'one slot' },
          { label: 'Slot chosen', value: 'latest free' },
          { label: 'Best case (n jobs, latest deadline d)', value: 'O(n log n + d)' },
          { label: 'Worst case', value: 'O(n log n + n × d)' },
          { label: 'Extra space', value: 'O(n + d)' },
        ]}
      />

      <Card title="Jobs">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField label="Deadlines" value={deadlinesText} onChange={setDeadlinesText} tone="plain" className="flex-1 basis-56" help={`One per job, 1 to ${MAX_DEADLINE}: the job must finish by then. Up to ${MAX_JOBS} jobs, named A, B, C ...`} />
          <TextField label="Profits" value={profitsText} onChange={setProfitsText} tone="plain" className="flex-1 basis-56" help={`One per job, in the same order, 1 to ${MAX_PROFIT}.`} />
          <PresetRow
            presets={PRESETS}
            onPick={(preset) => {
              setDeadlinesText(preset.deadlines);
              setProfitsText(preset.profits);
            }}
          />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="border border-plain bg-plain-soft">Slots a job can use</Swatch>
            <Swatch className="bg-compare">Slot being tried</Swatch>
            <Swatch className="bg-done">Job in its slot</Swatch>
            <Swatch className="border border-dashed border-danger bg-danger-soft">Skipped: no slot</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Job scheduling with deadlines, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={jobsSources} pseudocode={jobsPseudocode} line={current ? current.line : -1} />}>
              <Board caption="Each job takes one slot of time. A job with deadline 3 may use slot 1, 2 or 3. The jobs are tried from the best paid down, and each looks for a free slot starting at its deadline and moving earlier.">
                <Picture trace={trace} step={current} />
              </Board>
              <StepNote>{current ? current.note : 'Press play to sort the jobs by profit, then drop each one into the latest free slot before its deadline.'}</StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Jobs placed" value={placed} />
                <Counter label="Jobs skipped" value={skipped} />
                <Counter label="Profit so far" value={current?.profit ?? 0} />
                <Counter label="Best possible" value={finished ? best : '?'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the jobs above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'Each job takes one unit of time, only one job runs at a time, and a job pays its profit only if it finishes by its deadline.',
          'Sort the jobs by profit, highest first.',
          'Make one slot per unit of time, up to the latest deadline. Slot t runs from time t − 1 to time t.',
          'For each job in turn, look at the slot at its deadline. If it is taken, try the one before, and so on. Put the job in the first free slot found.',
          'Choosing the latest free slot keeps the early slots open for later jobs whose deadlines are sooner.',
          'If every slot up to its deadline is taken, skip the job: all the jobs in those slots pay at least as much.',
          'Sorting takes O(n log n) time, and each of the n jobs may scan up to d slots, where d is the latest deadline: O(n log n + n × d) in all. A disjoint-set structure can find the free slot faster.',
        ]}
      />
    </>
  );
}
