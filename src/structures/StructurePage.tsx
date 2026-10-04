// The page for one data structure: the list of operations to carry out, the
// animated picture, a description of each step, and the code in five forms.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../components/PlayerControls';
import { Card, ErrorNote, PageHeader, PresetButton, cx } from '../components/ui';
import { CodePanel } from '../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../hooks/usePlayer';
import { MAX_OPS, MAX_VALUE, opText, parseOps, type Structure } from './types';

const randomValue = () => 1 + Math.floor(Math.random() * MAX_VALUE);

export function StructurePage({ structure }: { structure: Structure }) {
  const [text, setText] = useState(structure.defaultOps);

  const parsed = useMemo(() => parseOps(text, structure.operations), [text, structure]);
  const steps = useMemo(() => (parsed.ops ? structure.run(parsed.ops) : []), [structure, parsed.ops]);
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);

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
      <PageHeader tags={['Data structures']} title={structure.name} summary={structure.summary} stats={structure.stats} />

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
          <span className="mt-1 block text-xs text-muted">
            Up to {MAX_OPS} operations, separated by commas. Values are whole numbers from 1 to {MAX_VALUE}.
          </span>
        </label>
        {parsed.error && <ErrorNote>{parsed.error}</ErrorNote>}

        <div className="mt-5 flex flex-wrap gap-x-10 gap-y-4 border-t border-line pt-5">
          <div>
            <span className="mb-2 block text-sm font-medium text-ink">Add an operation</span>
            <div className="flex flex-wrap gap-2">
              {structure.operations.map((operation) => (
                <PresetButton
                  key={operation.name}
                  onClick={() => append(operation.takesValue ? `${operation.name} ${randomValue()}` : operation.name)}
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
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            <Swatch className="bg-compare">Looking at</Swatch>
            <Swatch className="bg-done">Added or found</Swatch>
            <Swatch className="bg-swap">Removed</Swatch>
          </div>
        }
      >
        {parsed.ops && steps.length > 0 ? (
          <div className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)] 2xl:grid-cols-[minmax(0,1fr)_minmax(0,32rem)]">
              <div className="flex min-w-0 flex-col gap-4">
                {/* The list of operations, with the one being carried out picked out. */}
                <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                  {parsed.ops.map((op, index) => (
                    <li
                      key={index}
                      aria-current={current?.op === index ? 'step' : undefined}
                      className={cx(
                        'rounded-md border px-2 py-0.5 font-mono text-xs transition-colors',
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

                <p
                  aria-live="polite"
                  className={cx(
                    'm-0 min-h-12 rounded-xl border-l-4 px-4 py-3 text-sm leading-relaxed text-ink',
                    current?.error ? 'border-danger bg-danger/10' : 'border-accent-ink bg-accent-soft',
                  )}
                >
                  {current ? current.note : 'Press play, or step forward, to carry out the operations one at a time.'}
                </p>

                <div className="rounded-xl border border-line bg-sunken px-4 py-3">
                  <h3 className="m-0 mb-1.5 text-[11px] font-semibold tracking-wider text-muted uppercase">Results so far</h3>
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
                </div>
              </div>

              <CodePanel sources={structure.sources} pseudocode={structure.pseudocode} line={current ? current.line : -1} />
            </div>
          </div>
        ) : (
          <p className="m-0 text-sm text-ink-2">Fix the operations above to see the steps.</p>
        )}
      </Card>

      <Card title="How it works">
        <ol className="m-0 max-w-3xl list-decimal space-y-2 pl-5 text-sm leading-relaxed text-ink-2 marker:font-semibold marker:text-accent-ink">
          {structure.howItWorks.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ol>
      </Card>
    </>
  );
}

function Swatch({ className, children }: { className: string; children: string }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-xs text-ink-2">
      <span className={cx('h-2.5 w-2.5 rounded-sm', className)} />
      {children}
    </span>
  );
}
