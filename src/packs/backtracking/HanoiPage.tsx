// The Tower of Hanoi page. Three pegs with the discs drawn as wide bars that
// slide to their new peg on every move (motion layout animation), and the
// call stack beside them, so the visitor sees which call made each move.

import { LayoutGroup, motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { Card, Counter, CounterRow, ErrorNote, Field, HowItWorks, PageHeader, Panel, StepNote, Swatch, cx, inputClass } from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CallStack } from '../../dsa/CallStack';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { MAX_DISCS, MIN_DISCS, PEG_NAMES, fewestMoves, frameName, hanoiPseudocode, runHanoi, type HanoiFrame, type HanoiStep } from './hanoi';
import { hanoiSources } from './hanoiCode';
import { parseWhole } from './parse';
import { Board, PresetRow, StepCard } from './parts';
import { hanoiTrace } from './trace';

export const HANOI_SUMMARY =
  'Move a tower of discs to another peg, one disc at a time, never putting a bigger disc on a smaller one. Recursion solves it in 2ⁿ − 1 moves.';

const PRESETS = [
  { label: '3 discs: 7 moves', n: '3' },
  { label: '4 discs: 15 moves', n: '4' },
  { label: '2 discs: the smallest case', n: '2' },
  { label: '6 discs: 63 moves', n: '6' },
  { label: '7 discs: 127 moves, stack 7 deep', n: '7' },
];

type DiscState = 'idle' | 'mine' | 'moved' | 'done';

// Written out in full so Tailwind can see the class names.
const discClass: Record<DiscState, string> = {
  idle: 'border-line-strong bg-bar text-ink',
  mine: 'border-compare bg-bar text-ink',
  moved: 'border-swap bg-swap text-on-signal',
  done: 'border-done bg-done text-on-signal',
};

const NO_STEPS: HanoiStep[] = [];
const DISC_HEIGHT = 34;

/** The three pegs and their discs. Each disc keeps one layoutId, so a move slides it across. */
function Pegs({ n, step, finished }: { n: number; step?: HanoiStep; finished: boolean }) {
  const pegs = step?.pegs ?? [Array.from({ length: n }, (_, i) => n - i), [], []];
  const frame: HanoiFrame | undefined = step?.frames[step.frames.length - 1];
  const roles = (peg: number): string[] => {
    if (!frame) return peg === 0 ? ['start'] : peg === 2 ? ['goal'] : [];
    return [frame.source === peg && 'source', frame.target === peg && 'target', frame.spare === peg && 'spare'].filter((r): r is string => !!r);
  };
  const state = (disc: number): DiscState => {
    if (finished) return 'done';
    if (step?.moved?.disc === disc) return 'moved';
    if (frame && disc <= frame.n) return 'mine';
    return 'idle';
  };
  const label = `Peg A holds ${describe(pegs[0])}, peg B holds ${describe(pegs[1])}, peg C holds ${describe(pegs[2])}.`;

  return (
    <div role="img" aria-label={label} className="grid min-w-[17rem] grid-cols-3 gap-3 sm:gap-6">
      <LayoutGroup>
        {pegs.map((discs, peg) => (
          <div key={PEG_NAMES[peg]} className="flex min-w-0 flex-col items-center">
            <div className="relative flex w-full flex-col-reverse items-center" style={{ height: (n + 1.2) * DISC_HEIGHT }}>
              {/* The rod. The discs are drawn over it. */}
              <span aria-hidden="true" className="absolute bottom-0 left-1/2 w-2 -translate-x-1/2 rounded-t-sm bg-line-strong" style={{ height: (n + 0.8) * DISC_HEIGHT }} />
              {discs.map((disc) => (
                <motion.div
                  key={disc}
                  layoutId={`disc-${disc}`}
                  transition={{ duration: 0.35, ease: 'easeInOut' }}
                  className={cx(
                    'relative z-10 flex items-center justify-center rounded-md border-2 font-mono text-base font-bold transition-colors duration-200',
                    discClass[state(disc)],
                  )}
                  style={{ width: `${28 + (72 * disc) / n}%`, height: DISC_HEIGHT - 4, marginTop: 4 }}
                >
                  {disc}
                </motion.div>
              ))}
            </div>
            {/* The base the pegs stand on. */}
            <span aria-hidden="true" className="h-1.5 w-full rounded-sm bg-line-strong" />
            <span className="mt-2 font-mono text-2xl font-bold text-ink">{PEG_NAMES[peg]}</span>
            <span className="mt-1 flex min-h-5 flex-wrap justify-center gap-1">
              {roles(peg).map((role) => (
                <Tag key={role}>{role}</Tag>
              ))}
            </span>
          </div>
        ))}
      </LayoutGroup>
    </div>
  );
}

const describe = (discs: number[]) => (discs.length === 0 ? 'nothing' : `discs ${discs.join(', ')} from the bottom up`);

export function HanoiPage() {
  const [nText, setNText] = useState('4');
  const parsed = useMemo(() => parseWhole(nText, 'the number of discs', MIN_DISCS, MAX_DISCS), [nText]);
  const trace = useMemo(() => (parsed.value === undefined ? undefined : runHanoi(parsed.value)), [parsed.value]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  const log = useMemo(() => (trace ? hanoiTrace(trace) : undefined), [trace]);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const n = trace?.n ?? 0;
  const finished = steps.length > 0 && player.step === steps.length;
  const movesSoFar = trace ? trace.moves.slice(0, current?.moves ?? 0) : [];

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Recursion and backtracking']}
        title="Tower of Hanoi"
        summary={HANOI_SUMMARY}
        stats={[
          { label: 'Moves for n discs', value: '2ⁿ − 1' },
          { label: 'Time', value: 'O(2ⁿ)' },
          { label: 'Deepest call stack', value: 'n calls' },
          { label: 'Best, average, worst', value: 'all 2ⁿ − 1 moves, n = discs' },
          { label: 'Posed by', value: 'Lucas, 1883' },
        ]}
      />

      <Card title="How many discs">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <Field label="Discs" help={`A whole number from ${MIN_DISCS} to ${MAX_DISCS}. Each extra disc doubles the work.`} className="max-w-72">
            <input type="number" min={MIN_DISCS} max={MAX_DISCS} value={nText} onChange={(event) => setNText(event.target.value)} className={cx(inputClass, 'w-28')} />
          </Field>
          <PresetRow presets={PRESETS} onPick={(preset) => setNText(preset.n)} />
        </div>
        {parsed.error && <ErrorNote>{parsed.error} More discs would need hundreds of moves and would not fit the pegs.</ErrorNote>}
      </Card>

      <StepCard
        ready={!!trace}
        player={player}
        region="Tower of Hanoi, step by step"
        legend={
          <>
            <Swatch className="border-2 border-compare bg-bar">Discs the running call must move</Swatch>
            <Swatch className="bg-swap">Just moved</Swatch>
            <Swatch className="bg-bar">Waiting</Swatch>
            <Swatch className="bg-done">All on the goal peg</Swatch>
          </>
        }
        code={<CodePanel sources={hanoiSources} pseudocode={hanoiPseudocode} line={current ? current.line : -1} />}
      >
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,19rem)]">
          <Board caption="Only the top disc of a peg can move, and it may only land on an empty peg or a bigger disc. The tags show the pegs of the call that is running.">
            <Pegs n={n} step={current} finished={finished} />
          </Board>
          <CallStack frames={current ? current.frames.map(frameName) : []} />
        </div>

        <StepNote>
          {current ? current.note : `Press play to move ${n} discs from A to C. Watch the call stack on the right grow and shrink as the calls start and return.`}
        </StepNote>
        {log && <StepLog trace={log} player={player} />}

        <CounterRow>
          <Counter label="Moves" value={`${current?.moves ?? 0} of ${fewestMoves(n)}`} />
          <Counter label="Calls made" value={current?.calls ?? 0} />
          <Counter label="On the stack now" value={current?.frames.length ?? 0} />
        </CounterRow>

        <Panel title="Moves so far" hint="disc, from peg, to peg">
          {movesSoFar.length === 0 ? (
            <p className="m-0 text-sm text-muted">No moves yet.</p>
          ) : (
            <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0">
              {movesSoFar.map((move, i) => (
                <li
                  key={i}
                  className={cx(
                    'rounded-md border px-2 py-0.5 font-mono text-sm transition-colors duration-200',
                    i === movesSoFar.length - 1 && current?.kind === 'move' ? 'border-swap bg-danger-soft text-ink' : 'border-line bg-surface text-ink-2',
                  )}
                >
                  {move.disc}: {PEG_NAMES[move.from]} to {PEG_NAMES[move.to]}
                </li>
              ))}
            </ol>
          )}
        </Panel>
      </StepCard>

      <HowItWorks
        steps={[
          'The rules: move one disc at a time, take only the top disc of a peg, and never put a bigger disc on a smaller one.',
          'Think about the biggest disc. Before it can move, every smaller disc must be out of the way, stacked on the spare peg.',
          'So to move n discs from the source to the target: move the top n − 1 discs to the spare peg, move disc n to the target, then move the n − 1 discs from the spare onto it.',
          'Moving n − 1 discs is the same puzzle, only smaller, so the function calls itself. With one disc there is nothing to clear: just move it. That is the base case, which stops the calls.',
          'Each call waits on the call stack while the smaller call runs. The stack is never more than n calls deep.',
          'Every extra disc doubles the work and adds one move, so n discs take 2ⁿ − 1 moves. 64 discs at one move a second would take about 585 billion years.',
        ]}
      />
    </>
  );
}
