// The page shared by this pack's array-built structures (max-heap, segment
// tree, Fenwick tree, sparse table). The visitor types the starting values and
// a list of operations; the structure is built from the values first, then the
// operations run one after another. The page only draws the steps it is given.

import { useMemo, useState, type ReactNode } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  Panel,
  PresetButton,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import type { Sources } from '../../dsa/code';
import type { Trace } from '../../engine/trace';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { MAX_COMMANDS, commandText, parseCommands, parseValues, type Command, type CommandDef, type ValueRule } from './input';

/** One step of a run. `op` is -1 while the structure is being built, otherwise the place of the operation in the list. */
export interface LabStep<S> {
  op: number;
  line: number;
  note: string;
  /** What the operation gave back, for example "query 2 5 returns 21". */
  result?: string;
  /** The operation could not be done, for example taking from an empty heap. */
  error?: boolean;
  state: S;
}

export interface LabTrace<S> {
  /** The picture before anything has happened. */
  start: S;
  steps: LabStep<S>[];
}

export interface LabConfig<S> {
  name: string;
  group: string;
  aka?: string;
  summary: string;
  stats: { label: string; value: string }[];
  values: ValueRule & { label: string; help: string; default: string };
  commands: CommandDef[];
  /** One line under the operations box: what each operation does. */
  commandsHelp: string;
  defaultCommands: string;
  /** What the build phase is called in the list of operations, for example "build". */
  buildLabel: string;
  presets: { label: string; values: string; commands: string }[];
  run: (values: number[], commands: Command[]) => LabTrace<S>;
  legend: { className: string; label: string }[];
  View: (props: { state: S }) => ReactNode;
  /** Counters or panels under the step note. */
  Extra?: (props: { state: S; step: number }) => ReactNode;
  pseudocode: string[];
  sources: Sources;
  howItWorks: string[];
  /** Wraps a run in the shared trace shape, for the text version of the steps (trace.ts). */
  toTrace?: (values: number[], commands: Command[], run: LabTrace<S>) => Trace<unknown, unknown, unknown>;
  /** Cards between the step-by-step card and How it works. */
  after?: ReactNode;
}

const NO_STEPS: LabStep<never>[] = [];

export function LabPage<S>({ config }: { config: LabConfig<S> }) {
  const [valuesText, setValuesText] = useState(config.values.default);
  const [commandsText, setCommandsText] = useState(config.defaultCommands);

  const parsed = useMemo(() => parseValues(valuesText, config.values), [valuesText, config.values]);
  const n = parsed.values?.length ?? 0;
  const commands = useMemo(
    () => (parsed.values ? parseCommands(commandsText, config.commands, parsed.values.length) : {}),
    [commandsText, config.commands, parsed.values],
  );
  const trace = useMemo(
    () => (parsed.values && commands.commands ? config.run(parsed.values, commands.commands) : undefined),
    [config, parsed.values, commands.commands],
  );
  const steps: LabStep<S>[] = trace?.steps ?? NO_STEPS;
  // The same steps in the shared trace shape, for the text version of the steps.
  const log = useMemo(
    () => (trace && trace.steps.length > 0 && parsed.values && commands.commands && config.toTrace ? config.toTrace(parsed.values, commands.commands, trace) : undefined),
    [config, trace, parsed.values, commands.commands],
  );
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const state = current?.state ?? trace?.start;
  const error = parsed.error ?? commands.error;

  // What the operations so far have given back: the newest result of each.
  const latest = new Map<number, string>();
  for (const step of steps.slice(0, player.step)) if (step.result) latest.set(step.op, step.result);
  const results = [...latest.values()];

  const chips = [config.buildLabel, ...(commands.commands ?? []).map(commandText)];

  return (
    <>
      <PageHeader tags={['Data structures', config.group]} title={config.name} aka={config.aka} summary={config.summary} stats={config.stats} />

      <Card title="Values and operations">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label={config.values.label}
            tone="plain"
            value={valuesText}
            onChange={setValuesText}
            className="flex-1 basis-72"
            help={config.values.help}
          />
          <TextField
            label="Operations, in order"
            value={commandsText}
            onChange={setCommandsText}
            className="flex-[2] basis-96"
            help={`${config.commandsHelp} Up to ${MAX_COMMANDS}, separated by commas.`}
          />
          <div className="min-w-0 basis-full">
            <span className="mb-1.5 block text-sm font-medium text-ink">Try an example</span>
            <div className="flex flex-wrap gap-2">
              {config.presets.map((preset) => (
                <PresetButton
                  key={preset.label}
                  onClick={() => {
                    setValuesText(preset.values);
                    setCommandsText(preset.commands);
                  }}
                >
                  {preset.label}
                </PresetButton>
              ))}
            </div>
          </div>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            {config.legend.map((entry) => (
              <Swatch key={entry.label} className={entry.className}>
                {entry.label}
              </Swatch>
            ))}
          </Legend>
        }
      >
        {trace && state !== undefined ? (
          <div role="region" aria-label={`${config.name}, step by step`} className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={config.sources} pseudocode={config.pseudocode} line={current ? current.line : -1} />}>
              {/* The build, then the operations, with the one being carried out picked out. */}
              <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0" aria-label="Operations">
                {chips.map((text, index) => {
                  const op = index - 1;
                  const now = current?.op === op;
                  const past = current !== undefined && op < current.op;
                  return (
                    <li
                      key={index}
                      aria-current={now ? 'step' : undefined}
                      className={cx(
                        'rounded-md border px-2 py-0.5 font-mono text-sm transition-colors',
                        now ? 'border-accent bg-accent font-semibold text-on-accent' : past ? 'border-line bg-raised text-ink-2' : 'border-line text-muted',
                      )}
                    >
                      {text}
                    </li>
                  );
                })}
              </ol>

              <config.View state={state} />

              <StepNote error={current?.error}>
                {current
                  ? current.note
                  : `Press play, or step forward, to build the structure from the ${n} values and then carry out the operations one at a time.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              {config.Extra && <config.Extra state={state} step={player.step} />}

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
          <p className="m-0 text-base text-ink-2">Fix the values or operations above to see the steps.</p>
        )}
      </Card>

      {config.after}

      <HowItWorks steps={config.howItWorks} />
    </>
  );
}
