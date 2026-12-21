// Small pieces shared by the pages of the recursion and backtracking pack: the
// board a picture sits on, the row of example buttons, the "Step by step"
// card, and the stride choice for runs that are too long to watch one step
// at a time.

import type { ReactNode } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { Card, Legend, PresetButton, Segmented, SimLayout } from '../../components/ui';
import type { Player } from '../../hooks/usePlayer';

/** The squared board a picture is drawn on. Wide pictures scroll inside it on a narrow screen. */
export function Board({ children, caption }: { children: ReactNode; caption?: ReactNode }) {
  return (
    <div className="stage-grid min-w-0 rounded-xl border border-line">
      <div className="scroll-thin overflow-x-auto px-3 py-4 sm:px-5 sm:py-5">{children}</div>
      {caption && <p className="m-0 max-w-[72ch] px-4 pb-4 text-sm text-muted sm:px-5">{caption}</p>}
    </div>
  );
}

/** The "Try an example" buttons of an input card. */
export function PresetRow<T extends { label: string }>({
  presets,
  onPick,
  title = 'Try an example',
}: {
  presets: T[];
  onPick: (preset: T) => void;
  title?: string;
}) {
  return (
    <div className="min-w-0 basis-full">
      <span className="mb-1.5 block text-sm font-medium text-ink">{title}</span>
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => (
          <PresetButton key={preset.label} onClick={() => onPick(preset)}>
            {preset.label}
          </PresetButton>
        ))}
      </div>
    </div>
  );
}

/** The "Step by step" card: the colour key, the player, then the picture beside the code. */
export function StepCard({
  legend,
  player,
  code,
  ready = true,
  notReady = 'Fix the input above to see the steps.',
  extra,
  region,
  children,
}: {
  legend: ReactNode;
  player: Player;
  code?: ReactNode;
  /** The name of the step-by-step region for screen readers, for example "Tower of Hanoi, step by step". */
  region?: string;
  /** False while the input has an error: the card then says so instead. */
  ready?: boolean;
  notReady?: string;
  /** Shown beside the player, for example the stride choice. */
  extra?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card title="Step by step" action={<Legend>{legend}</Legend>}>
      {ready ? (
        <div role={region ? 'region' : undefined} aria-label={region} className="flex flex-col gap-5">
          <div className="flex flex-col gap-3">
            <PlayerControls player={player} />
            {extra}
          </div>
          <SimLayout code={code}>{children}</SimLayout>
        </div>
      ) : (
        <p className="m-0 text-base text-ink-2">{notReady}</p>
      )}
    </Card>
  );
}

export type Stride = '1' | '10' | '100';

const STRIDES: { id: Stride; label: string }[] = [
  { id: '1', label: 'Every step' },
  { id: '10', label: '10 at a time' },
  { id: '100', label: '100 at a time' },
];

/**
 * Keeps every `stride`-th step and always the last one, so a long run can be
 * played in bigger jumps. The counters in each step are running totals, so a
 * skipped step loses nothing but its note.
 */
export function strideSteps<T>(steps: T[], stride: Stride): T[] {
  const every = Number(stride);
  if (every <= 1 || steps.length === 0) return steps;
  const kept = steps.filter((_, i) => (i + 1) % every === 0);
  if (steps.length % every !== 0) kept.push(steps[steps.length - 1]);
  return kept;
}

/** The choice of stride, with a line saying how long the run is. */
export function StrideChoice({ stride, onChange, total }: { stride: Stride; onChange: (stride: Stride) => void; total: number }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
      <div className="scroll-thin max-w-full overflow-x-auto">
        <div className="w-max">
          <Segmented label="How many steps one press moves" options={STRIDES} current={stride} onChange={onChange} />
        </div>
      </div>
      <span className="text-sm text-muted">
        The whole run is {total.toLocaleString('en-GB')} steps. Bigger jumps skip the notes in between but keep every count.
      </span>
    </div>
  );
}
