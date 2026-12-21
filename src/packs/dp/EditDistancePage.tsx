// The edit distance page: two words, the table of fewest edits filled cell by
// cell, then the walk back from the corner. Under the table, the edits found
// line the two words up column by column.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, SimLayout, StepNote, Swatch, TextField, cx } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { DpTable, type HeadMark } from './DpTable';
import { MAX_EDIT, editPseudocode, runEditDistance, type Edit, type EditKind, type EditStep } from './editDistance';
import { editSources } from './editDistanceCode';
import { parseWord } from './parse';
import { Board, PresetRow, TableLegend } from './parts';
import { editTrace } from './trace';

export const EDIT_SUMMARY =
  'Count the fewest one-letter inserts, deletes and replacements that turn one word into another. Spell checkers use it to suggest the word you meant.';

const PRESETS = [
  { label: 'KITTEN to SITTING', a: 'KITTEN', b: 'SITTING' },
  { label: 'SUNDAY to SATURDAY', a: 'SUNDAY', b: 'SATURDAY' },
  { label: 'FLAW to LAWN', a: 'FLAW', b: 'LAWN' },
  { label: 'INTENTION to EXECUTION', a: 'INTENTION', b: 'EXECUTION' },
  { label: 'Same word', a: 'LEVEL', b: 'LEVEL' },
  { label: 'Nothing shared', a: 'CAT', b: 'DOG' },
];

const NO_STEPS: EditStep[] = [];

// Written out in full so Tailwind can see the class names.
const editBox: Record<EditKind, string> = {
  keep: 'border-line-strong bg-raised',
  replace: 'border-violet bg-violet-soft',
  delete: 'border-danger bg-danger-soft',
  insert: 'border-cyan bg-cyan-soft',
};

/** A letter of the line-up, or a dashed gap where one word has no letter. */
function Letter({ letter, kind }: { letter: string | null; kind: EditKind }) {
  return (
    <span
      className={cx(
        'flex h-11 w-11 items-center justify-center rounded-md border font-mono text-lg font-semibold transition-colors duration-200',
        letter === null ? 'border-dashed border-line-strong text-muted' : cx(editBox[kind], 'text-ink'),
      )}
    >
      {letter ?? '–'}
    </span>
  );
}

/** The two words lined up by the edits found so far: first word on top, second word below. */
function LineUp({ edits }: { edits: Edit[] }) {
  return (
    <div className="scroll-thin overflow-x-auto">
      <div className="flex w-max items-start gap-1.5">
        <div className="flex flex-col gap-1.5 pr-2 text-sm text-muted">
          <span className="flex h-11 items-center">From</span>
          <span className="flex h-11 items-center">To</span>
        </div>
        {edits.map((edit, k) => (
          <div key={k} className="flex flex-col items-center gap-1.5">
            <Letter letter={edit.from} kind={edit.kind} />
            <Letter letter={edit.to} kind={edit.kind} />
            <span className="font-mono text-xs text-muted">{edit.kind}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

const marks = (size: number, current: number | undefined): (HeadMark | undefined)[] =>
  Array.from({ length: size }, (_, k) => (k === current ? 'current' : undefined));

export function EditDistancePage() {
  const [aText, setAText] = useState('KITTEN');
  const [bText, setBText] = useState('SITTING');

  const a = useMemo(() => parseWord(aText, 'the first word', MAX_EDIT), [aText]);
  const b = useMemo(() => parseWord(bText, 'the second word', MAX_EDIT), [bText]);
  const trace = useMemo(() => (a.value && b.value ? runEditDistance(a.value, b.value) : undefined), [a.value, b.value]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  // The text version of the same steps the player plays.
  const log = useMemo(() => (trace ? editTrace(trace) : undefined), [trace]);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const error = a.error ?? b.error;
  const walking = current !== undefined && current.line >= 6;
  const finished = trace !== undefined && player.step === steps.length;
  const real = current?.edits.filter((edit) => edit.kind !== 'keep').length ?? 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Dynamic programming']}
        title="Edit distance"
        aka="Levenshtein distance"
        summary={EDIT_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(m × n)' },
          { label: 'Best, average, worst', value: 'all O(m × n)' },
          { label: 'Extra memory', value: 'O(m × n)' },
          { label: 'm, n', value: 'letters in each word' },
          { label: 'Edits', value: 'insert, delete, replace' },
          { label: 'Described', value: '1965, Levenshtein' },
          { label: 'Used in', value: 'spell checkers, DNA' },
        ]}
      />

      <Card title="From one word to another">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField label="Start with (down the side)" value={aText} onChange={setAText} tone="plain" className="flex-1 basis-56" maxLength={20} help={`Letters A to Z, up to ${MAX_EDIT}.`} />
          <TextField label="End with (along the top)" value={bText} onChange={setBText} tone="cipher" className="flex-1 basis-56" maxLength={20} help={`Letters A to Z, up to ${MAX_EDIT}.`} />
          <PresetRow
            presets={PRESETS}
            onPick={(preset) => {
              setAText(preset.a);
              setBText(preset.b);
            }}
          />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <TableLegend />
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Edit distance, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={editSources} pseudocode={editPseudocode} line={current ? current.line : -1} />}>
              <Board caption={`Cell (i, j) holds the fewest edits that turn the first i letters of ${trace.a} into the first j letters of ${trace.b}. The small arrows point to the cells that give that number: diagonal for keep or replace, up for delete, left for insert.`}>
                <DpTable
                  label={`The edit table for ${trace.a} and ${trace.b}. ${current ? `${current.table.flat().filter((v) => v !== null).length} cells filled.` : 'Nothing filled yet.'}`}
                  rowHeads={[{ text: '', sub: '0' }, ...[...trace.a].map((letter, i) => ({ text: letter, sub: String(i + 1) }))]}
                  colHeads={[{ text: '', sub: '0' }, ...[...trace.b].map((letter, j) => ({ text: letter, sub: String(j + 1) }))]}
                  values={(current?.table ?? trace.table.map((row) => row.map(() => null))).map((row) => row.map((v) => (v === null ? null : String(v))))}
                  current={current?.current}
                  reads={current?.reads}
                  path={current?.path}
                  dirs={trace.dirs}
                  rowMarks={marks(trace.a.length + 1, current?.row)}
                  colMarks={marks(trace.b.length + 1, current?.col)}
                />
              </Board>

              <StepNote>{current ? current.note : `Press play to work out, cell by cell, how many edits turn ${trace.a} into ${trace.b}.`}</StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Cells worked out" value={`${Math.max(0, Math.min(player.step - 2, trace.a.length * trace.b.length))} of ${trace.a.length * trace.b.length}`} />
                <Counter label="Edit distance" value={walking ? trace.distance : '?'} />
                <Counter label="Edits found" value={walking ? `${real} of ${trace.distance}` : '0'} />
              </CounterRow>

              <Panel title="The two words lined up" hint={walking ? 'found from the end, right to left' : undefined}>
                {walking && current.edits.length > 0 ? (
                  <div className="flex flex-col gap-3">
                    <LineUp edits={current.edits} />
                    <Legend>
                      <Swatch className="border border-line-strong bg-raised">Keep</Swatch>
                      <Swatch className="border border-violet bg-violet-soft">Replace</Swatch>
                      <Swatch className="border border-danger bg-danger-soft">Delete</Swatch>
                      <Swatch className="border border-cyan bg-cyan-soft">Insert</Swatch>
                    </Legend>
                  </div>
                ) : (
                  <p className="m-0 py-1 text-sm text-muted">{walking ? 'The walk has just started.' : 'The walk back starts once the table is full.'}</p>
                )}
              </Panel>

              {finished && trace.distance > 0 && (
                <Panel title="The word after each edit">
                  <ol className="m-0 flex list-none flex-wrap items-center gap-x-2 gap-y-2 p-0">
                    {trace.words.map((word, k) => (
                      <li key={k} className="flex items-center gap-2">
                        <span className="rounded-md border border-line-strong bg-raised px-2 py-1 font-mono text-base text-ink">{word}</span>
                        {k === 0 && <Tag>start</Tag>}
                        {k === trace.words.length - 1 && <Tag>end</Tag>}
                      </li>
                    ))}
                  </ol>
                </Panel>
              )}
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the words above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'An edit changes one letter: insert a letter, delete a letter, or replace one letter with another. The edit distance is the fewest edits from one word to the other.',
          'Cell (i, j) answers a smaller question: how many edits turn the first i letters of the first word into the first j letters of the second?',
          'Row 0 and column 0 are easy: from an empty word you can only insert, and to an empty word you can only delete.',
          'Every other cell looks at how the last letter is handled: delete it (the cell above, plus 1), insert the other word’s letter (the cell to the left, plus 1), or keep or replace it (the diagonal cell, plus 0 if the letters match and 1 if not). It takes the smallest.',
          'The bottom-right cell is the distance between the whole words.',
          'Walking back from that corner along cells that gave each number lists the edits, from last to first. There can be more than one best list; the walk picks one.',
        ]}
      />
    </>
  );
}
