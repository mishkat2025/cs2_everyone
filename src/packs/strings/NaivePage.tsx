// The naive string search page: the pattern slides one place at a time under
// the text, and every position is checked letter by letter from the left.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, SimLayout, StepNote } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { naivePseudocode, runNaive } from './naive';
import { naiveSources } from './naiveCode';
import { PresetRow, SearchFields, SearchLegend, describeMatches, searchStrip } from './parts';
import { Strip } from './Strip';
import { parseSearch, type SearchStep } from './search';
import { naiveTrace } from './trace';

export const NAIVE_SUMMARY =
  'Try the pattern at every position of the text and compare letter by letter. Simple and often fast enough, but repetitive text can make it check the same letters over and over.';

const PRESETS = [
  { label: 'Textbook: abacab', text: 'abacaabaccabacabaabb', pattern: 'abacab' },
  { label: 'Worst case: aaab in a row of a', text: 'aaaaaaaaaaaaaaaaaa', pattern: 'aaab' },
  { label: 'Overlapping matches', text: 'abababababa', pattern: 'aba' },
  { label: 'Not in the text', text: 'thequickbrownfox', pattern: 'cat' },
  { label: 'Digits of pi', text: '31415926535897932384', pattern: '535' },
];

const NO_STEPS: SearchStep[] = [];

export function NaivePage() {
  const [textRaw, setText] = useState(PRESETS[0].text);
  const [patternRaw, setPattern] = useState(PRESETS[0].pattern);

  const input = useMemo(() => parseSearch(textRaw, patternRaw), [textRaw, patternRaw]);
  const trace = useMemo(() => (input.text && input.pattern ? runNaive(input.text, input.pattern) : undefined), [input]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? naiveTrace(trace) : undefined), [trace]);

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Strings']}
        title="Naive string search"
        aka="brute-force search"
        summary={NAIVE_SUMMARY}
        stats={[
          { label: 'Best case', value: 'O(n)' },
          { label: 'Worst case', value: 'O(n × m)' },
          { label: 'Ordinary text', value: 'about O(n)' },
          { label: 'Extra memory', value: 'O(1)' },
          { label: 'Positions tried', value: 'n − m + 1' },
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
            <SearchLegend look={false} />
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Naive string search, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={naiveSources} pseudocode={naivePseudocode} line={current ? current.line : -1} />}>
              <Strip {...searchStrip(current, trace.text, trace.pattern)} />
              <StepNote>
                {current
                  ? current.note
                  : `Press play to slide ${trace.pattern} along ${trace.text}, one place at a time, comparing from the left each time.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Letter comparisons" value={current?.comparisons ?? 0} />
                <Counter label={`Position s, from 0 to ${trace.text.length - trace.pattern.length}`} value={current ? current.shift : '-'} />
                <Counter label="Matches" value={current?.found.length ?? 0} />
                <Counter label="Most it could take" value={(trace.text.length - trace.pattern.length + 1) * trace.pattern.length} />
              </CounterRow>
              {player.step === steps.length && (
                <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
                  Result: {describeMatches(trace.found)}. Each try starts again from the pattern&apos;s first letter, even when the letters just
                  compared already say where the next match could start. Knuth-Morris-Pratt uses exactly that information.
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
          'Put the pattern under the text so that its first letter sits under position s, starting with s = 0.',
          'Compare the letters one pair at a time from the left: T[s] with P[0], T[s + 1] with P[1], and so on.',
          'If every pair is the same, the pattern appears at s. If a pair differs, stop: the pattern cannot start at s.',
          'Either way, slide the pattern one place right and start again from its first letter, until it would hang off the end of the text.',
          'On ordinary text most tries fail on the first or second letter, so the search takes about n comparisons. On text like aaaa...a with the pattern aaab every try fails only at the last letter, which costs about n × m comparisons.',
        ]}
      />
    </>
  );
}
