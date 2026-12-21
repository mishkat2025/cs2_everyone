// The Rabin-Karp page: a yellow frame marks the window of the text being
// hashed, each letter shows the value it adds to the hash, and the working
// panel shows the arithmetic of every rolling update.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, NumberField, PageHeader, Panel, SimLayout, StepNote, Swatch } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { KeyTable, PresetRow, SearchFields, SearchLegend, Working, describeMatches } from './parts';
import { letterValue, parseHashSettings, rkPseudocode, runRabinKarp, type RkStep, type RkTrace } from './rabinKarp';
import { rabinKarpSources } from './rabinKarpCode';
import { parseSearch, plural, type Tone } from './search';
import { Strip, type Band, type BandTone, type StripProps } from './Strip';
import { rabinKarpTrace } from './trace';

export const RABIN_KARP_SUMMARY =
  'Compare numbers instead of letters: each window of the text gets a hash that is updated in a few sums as the window slides. Letters are checked only when the hashes agree.';

const PRESETS = [
  { label: 'Textbook: one false alarm', text: '2359023141526739921', pattern: '31415', base: '10', modulus: '13' },
  { label: 'Letters: abra', text: 'abracadabra', pattern: 'abra', base: '26', modulus: '101' },
  { label: 'Words: hello, with a false alarm', text: 'helloworldhello', pattern: 'hello', base: '26', modulus: '13' },
  { label: 'Tiny modulus: many false alarms', text: 'abcabcabcabcabc', pattern: 'bca', base: '10', modulus: '3' },
  { label: 'Worst case: every window matches', text: 'aaaaaaaaaaaa', pattern: 'aaa', base: '10', modulus: '13' },
];

const NO_STEPS: RkStep[] = [];

/** The colour of the band that carries the window's hash. */
const hashBandTone: Record<NonNullable<RkStep['verdict']>, BandTone> = {
  equal: 'look',
  differ: 'plain',
  match: 'found',
  'false-alarm': 'wrong',
};

function rkStrip(trace: RkTrace, step: RkStep | undefined): StripProps {
  const { text, pattern } = trace;
  const m = pattern.length;
  const values = (word: string) => [...word].map((ch) => String(letterValue(ch)));
  const shift = step?.shift ?? 0;

  const hashBands: Band[] = [];
  if (step && step.t !== null && step.line !== 9) {
    hashBands.push({ from: shift, length: m, tone: step.verdict ? hashBandTone[step.verdict] : 'look', text: `t = ${step.t}` });
  }
  const results: Band[] = [
    ...(step?.found ?? []).map((start) => ({ from: start, length: m, tone: 'found' as const, text: `at ${start}` })),
    ...(step?.falseAlarms ?? []).map((start) => ({ from: start, length: m, tone: 'wrong' as const, text: 'false alarm' })),
  ];

  return {
    label:
      `The text ${text}, with the window of ${m} letters starting at ${shift}` +
      (step && step.t !== null ? ` and hash ${step.t}` : '') +
      `. The pattern ${pattern} sits under it` +
      (step && step.p !== null ? ` with hash ${step.p}.` : '.'),
    text,
    textTones: step?.text,
    tags: step?.tags ?? {},
    textRows: [{ label: 'Value', values: values(text) }],
    bandRows: [
      { label: 'Window hash', bands: hashBands },
      { label: 'Found', bands: results },
    ],
    frame: step && step.line !== 0 && step.line !== 9 ? { from: shift, length: m } : undefined,
    pattern: { letters: pattern, shift, tones: step?.pattern, tags: step?.patternTags, rows: [{ label: 'Value', values: values(pattern) }] },
    jump: step?.from === undefined ? undefined : { from: step.from, to: shift },
  };
}

export function RabinKarpPage() {
  const [textRaw, setText] = useState(PRESETS[0].text);
  const [patternRaw, setPattern] = useState(PRESETS[0].pattern);
  const [baseRaw, setBase] = useState(PRESETS[0].base);
  const [modulusRaw, setModulus] = useState(PRESETS[0].modulus);

  const input = useMemo(() => parseSearch(textRaw, patternRaw), [textRaw, patternRaw]);
  const settings = useMemo(() => parseHashSettings(baseRaw, modulusRaw), [baseRaw, modulusRaw]);
  const trace = useMemo(
    () =>
      input.text && input.pattern && settings.base && settings.modulus ? runRabinKarp(input.text, input.pattern, settings.base, settings.modulus) : undefined,
    [input, settings],
  );
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? rabinKarpTrace(trace) : undefined), [trace]);

  const hashTone: Tone = current?.verdict === 'differ' ? 'mismatch' : current?.verdict ? 'match' : 'idle';

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Strings']}
        title="Rabin-Karp"
        aka="rolling hash search"
        summary={RABIN_KARP_SUMMARY}
        stats={[
          { label: 'Best case', value: 'O(n + m)' },
          { label: 'Usual time', value: 'O(n + m)' },
          { label: 'Worst case', value: 'O(n × m)' },
          { label: 'Update per slide', value: 'O(1)' },
          { label: 'Extra memory', value: 'O(1)' },
          { label: 'Published', value: '1987' },
          { label: 'n and m', value: 'text, pattern lengths' },
        ]}
      />

      <Card title="Text, pattern and hash">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <SearchFields text={textRaw} pattern={patternRaw} onText={setText} onPattern={setPattern} />
          <NumberField label="Base b" value={baseRaw} onChange={setBase} help="Each place is worth b times the next." />
          <NumberField label="Modulus q" value={modulusRaw} onChange={setModulus} help="Hashes run from 0 to q − 1." />
          <PresetRow
            presets={PRESETS}
            onPick={(preset) => {
              setText(preset.text);
              setPattern(preset.pattern);
              setBase(preset.base);
              setModulus(preset.modulus);
            }}
          />
        </div>
        <p className="mt-4 mb-0 max-w-[72ch] text-sm text-muted">Digits count as themselves in the hash, and letters a to z count as 1 to 26.</p>
        {input.error && <ErrorNote>{input.error}</ErrorNote>}
        {!input.error && settings.error && <ErrorNote>{settings.error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <SearchLegend>
              <Swatch className="border-2 border-compare">Window being hashed</Swatch>
              <Swatch className="border border-line bg-sunken">Leaves the window</Swatch>
              <Swatch className="bg-plain">Hashes differ</Swatch>
            </SearchLegend>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Rabin-Karp, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={rabinKarpSources} pseudocode={rkPseudocode} line={current ? current.line : -1} />}>
              <Strip {...rkStrip(trace, current)} />
              <StepNote>
                {current
                  ? current.note
                  : `Press play. Rabin-Karp turns ${trace.pattern} and every ${trace.pattern.length}-letter window of the text into a number from 0 to ${trace.modulus - 1}, and compares those numbers.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <div className="grid gap-4 md:grid-cols-[auto_minmax(0,1fr)]">
                <Panel title="Hashes">
                  <KeyTable
                    label={`Pattern hash ${current?.p ?? 'not known yet'}, window hash ${current?.t ?? 'not known yet'}.`}
                    entries={[
                      { key: 'p', value: current?.p == null ? '?' : String(current.p), tone: hashTone },
                      { key: 't', value: current?.t == null ? '?' : String(current.t), tone: hashTone },
                    ]}
                  />
                </Panel>
                <Panel title="Working" hint={`b = ${trace.base}, q = ${trace.modulus}, h = ${trace.high}`}>
                  {current && current.working2 ? (
                    <div className="grid gap-x-8 gap-y-3 xl:grid-cols-2">
                      <Working lines={current.working} />
                      <Working lines={current.working2} />
                    </div>
                  ) : current && current.working.length > 0 ? (
                    <Working lines={current.working} />
                  ) : (
                    <p className="m-0 text-sm text-muted">The arithmetic of each step appears here.</p>
                  )}
                </Panel>
              </div>
              <CounterRow>
                <Counter label="Hash comparisons" value={current?.hashChecks ?? 0} />
                <Counter label="Letter comparisons" value={current?.comparisons ?? 0} />
                <Counter label="False alarms" value={current?.falseAlarms.length ?? 0} />
                <Counter label="Matches" value={current?.found.length ?? 0} />
              </CounterRow>
              {player.step === steps.length && (
                <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
                  Result: {describeMatches(trace.found)}, with {plural(trace.falseAlarms.length, 'false alarm')}. Try a bigger prime modulus such
                  as 101 or 997: false alarms become rare, and letters are compared almost only where the pattern really is.
                </p>
              )}
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the inputs above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'Give every character a value, then read a word as a number in base b: with b = 10 the word 31415 is the number 31415.',
          'Such numbers get huge, so keep only the remainder after dividing by q. That remainder, from 0 to q − 1, is the hash.',
          'Hash the pattern once, and hash the first window of the text. If the two hashes differ, the window cannot be the pattern.',
          'To slide the window, take away the leaving letter (its value times h = b^(m − 1)), multiply by b to move every letter up one place, and add the arriving letter. That is a few sums, however long the pattern is.',
          'Equal hashes might be a coincidence, a false alarm, so the letters are then checked one by one. With a large prime q false alarms are rare and the search takes about n + m steps.',
          'Many patterns of the same length can be looked for at once by keeping their hashes in a set, which is where Rabin-Karp shines, for example when checking documents for copied passages.',
        ]}
      />
    </>
  );
}
