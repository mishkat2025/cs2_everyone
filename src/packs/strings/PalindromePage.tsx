// The longest palindrome page: a blue bar marks the centre being grown from,
// lo and hi walk outwards while the two ends agree, and a green bar keeps the
// best palindrome found so far.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, SimLayout, StepNote, Swatch, TextField } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { MAX_PALINDROME_TEXT, palindromePseudocode, runPalindrome, type PalStep, type PalTrace } from './palindrome';
import { palindromeSources } from './palindromeCode';
import { PresetRow } from './parts';
import { parseLetters } from './search';
import { Strip, type StripProps } from './Strip';
import { palindromeTrace } from './trace';

export const PALINDROME_SUMMARY =
  'Find the longest stretch of a text that reads the same both ways, by growing outwards from every possible centre. Simple, needs no extra memory, and takes O(n²) at worst.';

const PRESETS = [
  { label: 'Even length: xyzzyx', text: 'abaxyzzyxf' },
  { label: 'Classic: forgeeksskeegfor', text: 'forgeeksskeegfor' },
  { label: 'Odd length: banana', text: 'banana' },
  { label: 'A word hidden inside', text: 'myracecarisfast' },
  { label: 'No repeated letters', text: 'abcdefg' },
];

const NO_STEPS: PalStep[] = [];

function palStrip(trace: PalTrace, step: PalStep | undefined): StripProps {
  const best = step?.best;
  return {
    label:
      `The text ${trace.text}.` +
      (best ? ` The best palindrome so far is ${trace.text.slice(best.start, best.start + best.length)}, starting at ${best.start}.` : ''),
    text: trace.text,
    textTones: step?.tones,
    tags: step?.tags ?? {},
    bandRows: [
      { label: 'Centre', bands: step?.centre ? [{ ...step.centre, tone: 'plain', text: '' }] : [] },
      {
        label: 'Best so far',
        bands: best ? [{ from: best.start, length: best.length, tone: 'found', text: best.length >= 3 ? `length ${best.length}` : String(best.length) }] : [],
      },
    ],
  };
}

export function PalindromePage() {
  const [textRaw, setText] = useState(PRESETS[0].text);

  const input = useMemo(() => parseLetters(textRaw, 'the text', MAX_PALINDROME_TEXT), [textRaw]);
  const trace = useMemo(() => (input.value ? runPalindrome(input.value) : undefined), [input]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? palindromeTrace(trace) : undefined), [trace]);
  const centre = current?.centre ? 2 * current.centre.from + current.centre.length - 1 : undefined;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Strings']}
        title="Longest palindrome"
        aka="expand around centre"
        summary={PALINDROME_SUMMARY}
        stats={[
          { label: 'Centres', value: '2n − 1' },
          { label: 'Best case', value: 'O(n)' },
          { label: 'Ordinary text', value: 'about O(n)' },
          { label: 'Worst case', value: 'O(n²)' },
          { label: 'Extra memory', value: 'O(1)' },
          { label: 'Linear-time rival', value: 'Manacher, 1975' },
          { label: 'n', value: 'text length' },
        ]}
      />

      <Card title="Text">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Text"
            value={textRaw}
            onChange={setText}
            tone="plain"
            className="flex-[1_1_20rem]"
            maxLength={MAX_PALINDROME_TEXT + 10}
            help={`Letters a to z or digits 0 to 9, up to ${MAX_PALINDROME_TEXT}.`}
          />
          <PresetRow presets={PRESETS} onPick={(preset) => setText(preset.text)} />
        </div>
        {input.error && <ErrorNote>{input.error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Centre</Swatch>
            <Swatch className="bg-done">Ends agree, or the best so far</Swatch>
            <Swatch className="border border-done bg-key-soft">Inside the palindrome</Swatch>
            <Swatch className="bg-swap">Ends differ</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Longest palindrome, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={palindromeSources} pseudocode={palindromePseudocode} line={current ? current.line : -1} />}>
              <Strip {...palStrip(trace, current)} />
              <StepNote>
                {current
                  ? current.note
                  : `Press play. Every palindrome has a centre: a letter, or the gap between two letters. ${trace.text} has ${2 * trace.text.length - 1} of them, and each one is grown outwards in turn.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Comparisons" value={current?.comparisons ?? 0} />
                <Counter label={`Centre c, from 0 to ${2 * trace.text.length - 2}`} value={centre ?? '-'} />
                <Counter label="Best so far" value={current ? trace.text.slice(current.best.start, current.best.start + current.best.length) : '-'} />
                <Counter label="Best length" value={current?.best.length ?? 0} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the text above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'A palindrome reads the same forwards and backwards, like racecar or abba. It is a mirror image around its centre.',
          'An odd-length palindrome is centred on a letter (the e of racecar), an even-length one on the gap between two letters (the middle of abba). A text of n letters has 2n − 1 possible centres.',
          'From each centre, put lo and hi on either side and compare s[lo] with s[hi]. While they agree and stay inside the text, step both outwards.',
          'When they differ or run off the end, the letters strictly between lo and hi are the longest palindrome with that centre. Keep it if it beats the best so far.',
          'Each centre can grow up to n / 2 times, so text like aaaa...a costs about n² / 4 comparisons. Manacher\'s algorithm reuses the mirror image of earlier palindromes to do the same job in O(n).',
        ]}
      />
    </>
  );
}
