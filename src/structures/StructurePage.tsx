// The page for one data structure: the list of operations to carry out, the
// animated picture, a description of each step, and the code in five forms.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../components/PlayerControls';
import { Card, ErrorNote, HowItWorks, Legend, PageHeader, Panel, PresetButton, SimLayout, StepNote, Swatch, cx } from '../components/ui';
import { CodePanel } from '../dsa/CodePanel';
import { StepLog } from '../components/StepLog';
import { usePlayer, usePlayerKeys } from '../hooks/usePlayer';
import type { Trace } from '../engine/trace';
import { structureTrace } from './trace';
import { MAX_OPS, MAX_VALUE, opText, parseOps, type Op, type OpDef, type Step, type Structure } from './types';

const WORDS = ['cat', 'car', 'cart', 'dog', 'do', 'dot', 'ten', 'tea', 'to', 'in', 'inn'];

/** A value to go with an operation added by its button: "push 42", "union 3 7", "insert cat". */
function randomArgument(operation: OpDef): string {
  const min = operation.min ?? 1;
  const max = operation.max ?? MAX_VALUE;
  const number = () => min + Math.floor(Math.random() * (max - min + 1));
  if (operation.kind === 'word') return WORDS[Math.floor(Math.random() * WORDS.length)];
  if (operation.kind === 'pair') return `${number()} ${number()}`;
  return String(number());
}

export function StructurePage({
  structure,
  group,
  makeTrace,
}: {
  structure: Structure;
  /** The sidebar heading the structure sits under, shown in the trail above the title. */
  group?: string;
  /** The structure's own adapter for the text version of the steps; without one, the plain operation-by-operation trace. */
  makeTrace?: (ops: Op[], steps: Step<unknown>[]) => Trace<unknown, unknown, unknown>;
}) {
  const [text, setText] = useState(structure.defaultOps);

  const parsed = useMemo(() => parseOps(text, structure.operations), [text, structure]);
  const steps = useMemo(() => (parsed.ops ? structure.run(parsed.ops) : []), [structure, parsed.ops]);
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps in the shared trace shape, for the text version of the steps.
  const trace = useMemo(
    () =>
      parsed.ops && steps.length > 0
        ? (makeTrace ? makeTrace(parsed.ops, steps) : structureTrace(structure, parsed.ops, steps))
        : undefined,
    [structure, parsed.ops, steps, makeTrace],
  );

  // Before the first step, show the empty structure.
  const current = player.step > 0 ? steps[player.step - 1] : undefined;

  // What the operations so far have given back. A walk reports its output so
  // far on every step, so only the newest result of each operation is kept.
  const latest = new Map<number, string>();
  for (const step of steps.slice(0, player.step)) if (step.result) latest.set(step.op, step.result);
  const results = [...latest.values()];

  /** Adds one more operation to the end of the list. */
  const append = (operation: string) =>
    setText((old) => (old.trim() ? `${old.trim().replace(/,$/, '')}, ${operation}` : operation));

  return (
    <>
      <PageHeader
        tags={group ? ['Data structures', group] : ['Data structures']}
        title={structure.name}
        aka={structure.aka}
        summary={structure.summary}
        stats={structure.stats}
      />

      <Card title="Operations">
        <label className="block">
          <span className="mb-1.5 block text-sm font-medium text-ink">Operations to carry out, in order</span>
          <textarea
            value={text}
            onChange={(event) => setText(event.target.value)}
            rows={2}
            spellCheck={false}
            autoComplete="off"
            className="w-full rounded-lg border border-line-strong bg-sunken p-3 font-mono text-sm text-ink"
          />
          <span className="mt-1 block text-sm text-muted">Up to {MAX_OPS} operations, separated by commas.</span>
        </label>
        {parsed.error && <ErrorNote>{parsed.error}</ErrorNote>}

        <div className="mt-5 flex flex-wrap gap-x-10 gap-y-4 border-t border-line pt-5">
          <div>
            <span className="mb-2 block text-sm font-medium text-ink">Add an operation</span>
            <div className="flex flex-wrap gap-2">
              {structure.operations.map((operation) => (
                <PresetButton
                  key={operation.name}
                  onClick={() => append(operation.takesValue ? `${operation.name} ${randomArgument(operation)}` : operation.name)}
                >
                  + {operation.name}
                </PresetButton>
              ))}
              <PresetButton onClick={() => setText('')}>Clear</PresetButton>
            </div>
          </div>
          <div>
            <span className="mb-2 block text-sm font-medium text-ink">Try an example</span>
            <div className="flex flex-wrap gap-2">
              {structure.presets.map((preset) => (
                <PresetButton key={preset.label} onClick={() => setText(preset.ops)}>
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
            <Swatch className="bg-compare">Looking at</Swatch>
            <Swatch className="bg-done">Added or found</Swatch>
            <Swatch className="bg-swap">Removed</Swatch>
          </Legend>
        }
      >
        {parsed.ops && steps.length > 0 ? (
          <div role="region" aria-label={`${structure.name}, step by step`} className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout
              code={<CodePanel sources={structure.sources} pseudocode={structure.pseudocode} line={current ? current.line : -1} />}
            >
                {/* The list of operations, with the one being carried out picked out. */}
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
                      {opText(op)}
                    </li>
                  ))}
                </ol>

                {structure.render(current?.state)}

                <StepNote error={current?.error}>
                  {current ? current.note : 'Press play, or step forward, to carry out the operations one at a time.'}
                </StepNote>
                {trace && <StepLog trace={trace} player={player} />}

                <Panel title="Results so far">
                  {results.length === 0 ? (
                    <p className="m-0 text-sm text-muted">Nothing has been returned yet.</p>
                  ) : (
                    <ul className="m-0 flex list-none flex-wrap gap-x-5 gap-y-1 p-0 font-mono text-sm text-ink">
                      {results.map((result, index) => (
                        <li key={index} className={cx(index === results.length - 1 && 'font-semibold')}>
                          {result}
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

      <HowItWorks steps={structure.howItWorks} />
    </>
  );
}
