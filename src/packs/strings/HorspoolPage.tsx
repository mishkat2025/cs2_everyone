// The Boyer-Moore-Horspool page: the pattern is compared from its right end,
// and the shift table under the picture says how far it jumps each time.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Label, Legend, PageHeader, Panel, SimLayout, StepNote } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { OTHER, horspoolPseudocode, runHorspool, type HorspoolStep, type HorspoolTrace } from './horspool';
import { horspoolSources } from './horspoolCode';
import { runNaive } from './naive';
import { KeyTable, PresetRow, SearchFields, SearchLegend, columnsFor, describeMatches, searchStrip } from './parts';
import { parseSearch, type Tone } from './search';
import { Strip } from './Strip';
import { horspoolTrace } from './trace';

export const HORSPOOL_SUMMARY =
  'Compare the pattern from its right end, then jump ahead by a table of letters. On ordinary text most letters are skipped without ever being read.';

const PRESETS = [
  { label: 'Big jumps: example', text: 'hereisasimpleexample', pattern: 'example' },
  { label: 'Letters not in the pattern', text: 'findtheneedleinthehaystack', pattern: 'needle' },
  { label: 'Worst case: baaa in a row of a', text: 'aaaaaaaaaaaaaaaa', pattern: 'baaa' },
  { label: 'Overlapping matches', text: 'abababababa', pattern: 'aba' },
  { label: 'Digits of pi', text: '31415926535897932384', pattern: '9793' },
];

const NO_STEPS: HorspoolStep[] = [];

/** The shift table as boxes: one per letter of P[0..m - 2], and one for every other letter. */
function tableEntries(trace: HorspoolTrace, step: HorspoolStep | undefined): { key: string; value: string; tone?: Tone }[] {
  const m = trace.pattern.length;
  return [...trace.keys, OTHER].map((key) => ({
    key,
    value: !step ? '' : key === OTHER ? String(m) : String(step.shifts[key] ?? m),
    tone: !step ? 'empty' : step.key === key ? 'look' : 'idle',
  }));
}

export function HorspoolPage() {
  const [textRaw, setText] = useState(PRESETS[0].text);
  const [patternRaw, setPattern] = useState(PRESETS[0].pattern);

  const input = useMemo(() => parseSearch(textRaw, patternRaw), [textRaw, patternRaw]);
  const trace = useMemo(() => (input.text && input.pattern ? runHorspool(input.text, input.pattern) : undefined), [input]);
  const naiveCount = useMemo(() => (input.text && input.pattern ? runNaive(input.text, input.pattern).comparisons : 0), [input]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? horspoolTrace(trace) : undefined), [trace]);
  const columns = useMemo(() => (trace ? columnsFor(steps, trace.text, trace.pattern) : 0), [steps, trace]);

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Strings']}
        title="Boyer-Moore-Horspool"
        aka="Horspool's algorithm"
        summary={HORSPOOL_SUMMARY}
        stats={[
          { label: 'Best case', value: 'O(n / m)' },
          { label: 'Ordinary text', value: 'about n / m tries' },
          { label: 'Worst case', value: 'O(n × m)' },
          { label: 'Table', value: 'one entry per letter' },
          { label: 'Published', value: '1980' },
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
          <div role="region" aria-label="Boyer-Moore-Horspool, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={horspoolSources} pseudocode={horspoolPseudocode} line={current ? current.line : -1} />}>
              <div>
                <Label>{!current || current.phase === 'build' ? 'Phase 1 of 2: build the shift table from the pattern' : 'Phase 2 of 2: search, comparing from the right'}</Label>
                <Strip {...searchStrip(current, trace.text, trace.pattern, { columns })} />
              </div>
              <StepNote>
                {current
                  ? current.note
                  : `Press play. First Horspool works out how far ${trace.pattern} may jump for each letter, then it searches ${trace.text}, comparing from the right.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <Panel title="Shift table" hint={`Letters not listed shift by m = ${trace.pattern.length}`}>
                <KeyTable label={`Shift table: ${tableEntries(trace, current).map((entry) => `${entry.key} ${entry.value}`).join(', ')}.`} entries={tableEntries(trace, current)} />
              </Panel>
              <CounterRow>
                <Counter label="Letter comparisons" value={current?.comparisons ?? 0} />
                <Counter label="Positions tried" value={`${current?.tries ?? 0} of ${trace.text.length - trace.pattern.length + 1}`} />
                <Counter label="Matches" value={current?.found.length ?? 0} />
                <Counter label="Naive search would make" value={naiveCount} />
              </CounterRow>
              {player.step === steps.length && (
                <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
                  Result: {describeMatches(trace.found)}. Horspool made {trace.comparisons} letter comparisons where naive search makes {naiveCount}.
                  Longer patterns jump further, so they are often found faster.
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
          'Before searching, fill a table. For each letter in the pattern except the last, shift[c] is how far its rightmost copy is from the end. Every other letter gets the full length m.',
          'Put the pattern under the text and compare from its last letter, moving left, until a pair differs or the whole pattern matches.',
          "Either way, look at the text letter under the pattern's last place and slide the pattern by its shift. That lines up the rightmost copy of that letter in the pattern, so no match can be skipped.",
          'If that letter is not in the pattern at all, nothing can line up with it, and the pattern jumps its whole length.',
          'On ordinary text with a long pattern most jumps are long, so only about n / m positions are tried. Text such as aaaa...a with the pattern baaa still forces about n × m comparisons.',
          'Full Boyer-Moore adds a second table, the good-suffix rule, which uses the letters that did match. Horspool keeps only the simpler bad-character idea.',
        ]}
      />
    </>
  );
}
