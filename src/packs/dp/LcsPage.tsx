// The longest common subsequence page: two words, the table filled cell by
// cell with a small arrow showing where each value came from, then the walk
// back from the corner that reads out the answer.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, SimLayout, StepNote, TextField } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { DpTable, type HeadMark } from './DpTable';
import { MAX_LCS, lcsPseudocode, runLcs, type LcsStep } from './lcs';
import { lcsSources } from './lcsCode';
import { parseWord } from './parse';
import { Board, Box, PresetRow, TableLegend } from './parts';
import { lcsTrace } from './trace';

export const LCS_SUMMARY =
  'Find the longest run of letters that two words share in the same order, gaps allowed. It is the idea behind tools that compare files and line up DNA.';

const PRESETS = [
  { label: 'Textbook: ABCBDAB and BDCABA', a: 'ABCBDAB', b: 'BDCABA' },
  { label: 'STONE and LONGEST', a: 'STONE', b: 'LONGEST' },
  { label: 'SUNDAY and SATURDAY', a: 'SUNDAY', b: 'SATURDAY' },
  { label: 'Nothing in common', a: 'CAT', b: 'DOG' },
  { label: 'Hidden inside: ACE and ABCDE', a: 'ACE', b: 'ABCDE' },
];

const NO_STEPS: LcsStep[] = [];

/** Lights the header of the letter being compared (yellow) and the letters of the answer (green). */
function marks(size: number, current: number | undefined, used: number[]): (HeadMark | undefined)[] {
  return Array.from({ length: size }, (_, k) => (k === current ? 'current' : used.includes(k) ? 'done' : undefined));
}

export function LcsPage() {
  const [aText, setAText] = useState('ABCBDAB');
  const [bText, setBText] = useState('BDCABA');

  const a = useMemo(() => parseWord(aText, 'the first word', MAX_LCS), [aText]);
  const b = useMemo(() => parseWord(bText, 'the second word', MAX_LCS), [bText]);
  const trace = useMemo(() => (a.value && b.value ? runLcs(a.value, b.value) : undefined), [a.value, b.value]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  // The text version of the same steps the player plays.
  const log = useMemo(() => (trace ? lcsTrace(trace) : undefined), [trace]);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const error = a.error ?? b.error;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Dynamic programming']}
        title="Longest common subsequence"
        aka="LCS"
        summary={LCS_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(m × n)' },
          { label: 'Best, average, worst', value: 'all O(m × n)' },
          { label: 'm, n', value: 'letters in each word' },
          { label: 'Table', value: '(m+1) × (n+1)' },
          { label: 'Trying every subsequence', value: 'O(2ᵐ × n)' },
          { label: 'Used in', value: 'diff, git, DNA' },
        ]}
      />

      <Card title="Two words">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField label="First word (down the side)" value={aText} onChange={setAText} tone="plain" className="flex-1 basis-56" maxLength={20} help={`Letters A to Z, up to ${MAX_LCS}.`} />
          <TextField label="Second word (along the top)" value={bText} onChange={setBText} tone="plain" className="flex-1 basis-56" maxLength={20} help={`Letters A to Z, up to ${MAX_LCS}.`} />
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
            <TableLegend pathLabel="Walked back, letter in the answer" />
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Longest common subsequence, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={lcsSources} pseudocode={lcsPseudocode} line={current ? current.line : -1} />}>
              <Board caption="Cell (i, j) holds the length of the longest common subsequence of the first i letters down the side and the first j letters along the top. The small arrow points to where its value came from.">
                <DpTable
                  label={`The table for ${trace.a} and ${trace.b}. ${current ? `${current.table.flat().filter((v) => v !== null).length} cells filled.` : 'Nothing filled yet.'}`}
                  rowHeads={[{ text: '', sub: '0' }, ...[...trace.a].map((letter, i) => ({ text: letter, sub: String(i + 1) }))]}
                  colHeads={[{ text: '', sub: '0' }, ...[...trace.b].map((letter, j) => ({ text: letter, sub: String(j + 1) }))]}
                  values={(current?.table ?? trace.table.map((row) => row.map(() => null))).map((row) => row.map((v) => (v === null ? null : String(v))))}
                  current={current?.current}
                  reads={current?.reads}
                  path={current?.path}
                  dirs={trace.dirs}
                  rowMarks={marks(trace.a.length + 1, current?.row, current?.usedRows ?? [])}
                  colMarks={marks(trace.b.length + 1, current?.col, current?.usedCols ?? [])}
                />
              </Board>

              <StepNote>
                {current ? current.note : `Press play to fill the table for ${trace.a} and ${trace.b}, one cell at a time, row by row.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Cells worked out" value={`${Math.min(player.step > 0 ? player.step - 1 : 0, trace.a.length * trace.b.length)} of ${trace.a.length * trace.b.length}`} />
                <Counter label="Length of the answer" value={current && current.line >= 7 ? trace.length : '?'} />
              </CounterRow>

              <Panel title="The answer, read backwards from the corner" hint={current && current.line >= 7 ? `${current.found.length} of ${trace.length} letters` : undefined}>
                {current && current.line >= 7 ? (
                  trace.length === 0 ? (
                    <p className="m-0 py-1 text-sm text-muted">No letters in common: the answer is empty.</p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {Array.from({ length: trace.length }, (_, k) => {
                        // Letters are found from the end, so the answer fills in from the right.
                        const at = k - (trace.length - current.found.length);
                        return (
                          <Box key={k} tone={at >= 0 ? 'done' : 'empty'}>
                            {at >= 0 ? current.found[at] : ''}
                          </Box>
                        );
                      })}
                    </div>
                  )
                ) : (
                  <p className="m-0 py-1 text-sm text-muted">The walk back starts once the table is full.</p>
                )}
              </Panel>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the words above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'A subsequence keeps some letters of a word in their order and drops the rest: ACE is a subsequence of ABCDE. A common subsequence is one that both words contain.',
          'Trying every subsequence of a 30-letter word means over a billion tries. The table needs only one cell for each pair of prefixes (the first i letters of one word and the first j of the other).',
          'Row 0 and column 0 stand for an empty word, so they hold 0.',
          'If the last letters of the two prefixes match, that letter can end the common subsequence: take the cell up and to the left and add 1.',
          'If they differ, at least one of them is not used, so take the better of the cell above (drop the letter down the side) and the cell to the left (drop the letter along the top).',
          'The bottom-right cell is the length of the answer. Walking back from it, every diagonal step over a matching pair picks out one letter of the answer, from last to first.',
        ]}
      />
    </>
  );
}
