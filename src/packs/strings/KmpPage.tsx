// The Knuth-Morris-Pratt page. Phase 1 builds the failure table by sliding a
// copy of the pattern under the pattern itself. Phase 2 slides the pattern
// under the text, with the table riding along under it, and shows each jump.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Label, Legend, PageHeader, SimLayout, StepNote } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { runKmp, kmpPseudocode, type KmpStep, type KmpTrace } from './kmp';
import { kmpSources } from './kmpCode';
import { runNaive } from './naive';
import { PresetRow, SearchFields, SearchLegend, columnsFor, describeMatches, matchBands } from './parts';
import { parseSearch } from './search';
import { Strip, type StripProps } from './Strip';
import { kmpTrace } from './trace';

export const KMP_SUMMARY =
  'Find a pattern without ever stepping back in the text. A small table, built from the pattern alone, says how far the pattern can jump after a mismatch.';

const PRESETS = [
  { label: 'Textbook: ababaca', text: 'bacbabababacaab', pattern: 'ababaca' },
  { label: 'Long jumps: abcdabd', text: 'abcabcdababcdabcdabde', pattern: 'abcdabd' },
  { label: 'Worst case for naive: aaab', text: 'aaaaaaaaaaaaaaaaaa', pattern: 'aaab' },
  { label: 'Overlapping matches', text: 'aabaabaabaab', pattern: 'aabaab' },
  { label: 'No repeats in the pattern', text: 'thequickbrownfox', pattern: 'brown' },
];

const NO_STEPS: KmpStep[] = [];

const cells = (table: (number | null)[]) => table.map((value) => (value === null ? '' : String(value)));

/** The picture for one step: the pattern against its own copy while building, the text against the pattern while searching. */
function kmpStrip(trace: KmpTrace, step: KmpStep | undefined, searchColumns: number): StripProps {
  const { text, pattern } = trace;
  if (!step) {
    return {
      columns: searchColumns,
      label: `The text ${text} with the pattern ${pattern} under its start. The failure table is still empty.`,
      text,
      bandRows: [matchBands([], pattern.length)],
      pattern: { letters: pattern, shift: 0, rows: [{ label: 'fail', values: cells(new Array(pattern.length).fill(null)) }] },
    };
  }
  const jump = step.from === undefined ? undefined : { from: step.from, to: step.shift };
  if (step.phase === 'build') {
    return {
      label: `Building the failure table of ${pattern}. Filled so far: ${cells(step.table).filter(Boolean).join(', ')}.`,
      text: pattern,
      textLabel: 'Pattern',
      textTones: step.text,
      tags: step.tags,
      textRows: [{ label: 'fail', values: cells(step.table), tones: step.tableTones }],
      pattern: { label: 'Its prefix', letters: pattern.slice(0, step.prefix), shift: step.shift, tones: step.pattern, tags: step.patternTags },
      jump,
      columns: pattern.length,
    };
  }
  return {
    label:
      `The text ${text} with the pattern ${pattern} under position ${step.shift}. ` +
      (step.found.length > 0 ? `Matches so far start at ${step.found.join(', ')}.` : 'No matches yet.'),
    text,
    textTones: step.text,
    tags: step.tags,
    bandRows: [matchBands(step.found, pattern.length)],
    pattern: {
      letters: pattern,
      shift: step.shift,
      tones: step.pattern,
      tags: step.patternTags,
      rows: [{ label: 'fail', values: cells(step.table), tones: step.tableTones }],
    },
    jump,
    columns: searchColumns,
  };
}

export function KmpPage() {
  const [textRaw, setText] = useState(PRESETS[0].text);
  const [patternRaw, setPattern] = useState(PRESETS[0].pattern);

  const input = useMemo(() => parseSearch(textRaw, patternRaw), [textRaw, patternRaw]);
  const trace = useMemo(() => (input.text && input.pattern ? runKmp(input.text, input.pattern) : undefined), [input]);
  const naiveCount = useMemo(() => (input.text && input.pattern ? runNaive(input.text, input.pattern).comparisons : 0), [input]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? kmpTrace(trace) : undefined), [trace]);
  const phase = current ? current.phase : 'start';
  // Near the end of the text the pattern can hang off it; leave room for that from the start.
  const searchColumns = useMemo(() => (trace ? columnsFor(trace.steps.slice(trace.searchStart), trace.text, trace.pattern) : 0), [trace]);

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Strings']}
        title="Knuth-Morris-Pratt"
        aka="KMP"
        summary={KMP_SUMMARY}
        stats={[
          { label: 'Build the table', value: 'O(m)' },
          { label: 'Search', value: 'O(n)' },
          { label: 'Best, average, worst', value: 'O(n + m)' },
          { label: 'Extra memory', value: 'O(m)' },
          { label: 'Published', value: '1977' },
          { label: 'n and m', value: 'text, pattern lengths' },
        ]}
      />

      <Card title="Text and pattern">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <SearchFields text={textRaw} pattern={patternRaw} onText={setText} onPattern={setPattern} />
          <PresetRow
            presets={PRESETS}
            onPick={(preset) => {
              setText(preset.text);
              setPattern(preset.pattern);
            }}
          />
        </div>
        {input.error && <ErrorNote>{input.error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <SearchLegend />
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Knuth-Morris-Pratt, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={kmpSources} pseudocode={kmpPseudocode} line={current ? current.line : -1} />}>
              <div>
                <Label>
                  {phase === 'start'
                    ? 'The text and the pattern, with its failure table still empty'
                    : phase === 'build'
                      ? 'Phase 1 of 2: build the failure table from the pattern alone'
                      : 'Phase 2 of 2: search the text'}
                </Label>
                {/* A new key per phase: the two phases draw different rows, so the picture starts fresh instead of sliding between them. */}
                <Strip key={phase === 'build' ? 'build' : 'search'} {...kmpStrip(trace, current, searchColumns)} />
              </div>
              <StepNote>
                {current
                  ? current.note
                  : `Press play. First KMP studies ${trace.pattern} on its own to fill the table fail, then it searches ${trace.text} using that table.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Comparisons for the table" value={current?.buildComparisons ?? 0} />
                <Counter label="Comparisons in the search" value={current?.comparisons ?? 0} />
                <Counter label="Matches" value={current?.found.length ?? 0} />
                <Counter label="Naive search would make" value={naiveCount} />
              </CounterRow>
              {player.step === steps.length && (
                <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
                  Result: {describeMatches(trace.found)}. KMP made {trace.comparisons + trace.buildComparisons} comparisons in all, table
                  included; naive search makes {naiveCount} on the same input. The gap is widest on repetitive text such as the aaab example.
                </p>
              )}
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the text or the pattern above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'A border of a word is a part that is both its start (a prefix) and its end (a suffix), but not the whole word: ab is a border of abab.',
          'For every i, fail[i] is the length of the longest border of P[0..i]. It is built by sliding the pattern under itself, the same way the search slides it under the text.',
          'The search compares T[i] with P[j], where j is how many pattern letters already match. If they are equal, both move on.',
          'On a mismatch, the j letters just matched spell P[0..j − 1]. Its longest border is already in the right place under the text, so set j = fail[j − 1] and compare T[i] again. The text pointer i never moves back.',
          'Each comparison either moves i forward or moves the pattern right, so the search makes at most 2n comparisons and the table at most 2m.',
        ]}
      />
    </>
  );
}
