// The run-length encoding page. The input sits on top with a bar under each
// run (or each count and letter, when decoding), and the output grows in the
// row underneath, one piece per run.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Segmented, SimLayout, StepNote, Swatch, TextField } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { PresetRow } from './parts';
import { MAX_RLE_TEXT, parseCode, parsePlain, rleEncode, rlePseudocode, runDecode, runEncode, type RleMode, type RleStep, type RleTrace } from './rle';
import { rleSources } from './rleCode';
import { Strip, type StripProps } from './Strip';
import { rleTrace } from './trace';

export const RLE_SUMMARY =
  'The simplest compression: a run of the same letter becomes a count and the letter, so aaaab becomes 4a1b. Great for long runs, and worse than nothing without them.';

const ENCODE_PRESETS = [
  { label: 'Long runs', text: 'wwwwwwbbbwwwwbwwww' },
  { label: 'No runs: it gets longer', text: 'abcdef' },
  { label: 'One long run', text: 'aaaaaaaaaaaaaaaaaaaa' },
  { label: 'Runs of every length', text: 'aabcccccaaa' },
];

const DECODE_PRESETS = [
  { label: 'Six runs', text: '6w3b4w1b4w' },
  { label: 'A count of two digits', text: '12a' },
  { label: 'No runs', text: '1a1b1c1d1e1f' },
  { label: 'Mixed', text: '3x2y10z' },
];

const NO_STEPS: RleStep[] = [];

function rleStrip(trace: RleTrace, step: RleStep | undefined): StripProps {
  const encoding = trace.mode === 'encode';
  const output = step?.output ?? '';
  return {
    label:
      `${encoding ? 'The text' : 'The code'} ${trace.input}` + (output ? `, with the output so far: ${output}.` : '. Nothing has been written yet.'),
    text: trace.input,
    textLabel: encoding ? 'Text' : 'Code',
    textTones: step?.input,
    tags: step?.tags ?? {},
    bandRows: [
      {
        label: encoding ? 'Runs' : 'Pieces',
        bands: (step?.bands ?? []).map((band) => ({ from: band.from, length: band.length, text: band.text, tone: band.done ? 'output' : 'look' })),
      },
    ],
    pattern: { label: encoding ? 'Code' : 'Output', letters: output, shift: 0, tones: step?.outputTones },
    // The output can end up longer than the input: leave room for it from the start.
    columns: Math.max(trace.input.length, trace.output.length),
  };
}

export function RlePage() {
  const [mode, setMode] = useState<RleMode>('encode');
  const [plainRaw, setPlain] = useState(ENCODE_PRESETS[0].text);
  const [codeRaw, setCode] = useState(DECODE_PRESETS[0].text);
  const encoding = mode === 'encode';

  const input = useMemo(() => (encoding ? parsePlain(plainRaw) : parseCode(codeRaw)), [encoding, plainRaw, codeRaw]);
  const trace = useMemo(() => (input.value ? (encoding ? runEncode(input.value) : runDecode(input.value)) : undefined), [input, encoding]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(() => (trace ? rleTrace(trace) : undefined), [trace]);

  const inLength = trace?.input.length ?? 0;
  const outLength = trace?.output.length ?? 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Strings']}
        title="Run-length encoding"
        aka="RLE"
        summary={RLE_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(n)' },
          { label: 'Best case', value: 'one run: 20 letters to 3' },
          { label: 'Worst case', value: 'twice as long' },
          { label: 'Lossless', value: 'yes' },
          { label: 'Extra memory', value: 'O(1) besides the output' },
          { label: 'n', value: 'length of the text' },
        ]}
      />

      <Card title={encoding ? 'Text to encode' : 'Code to decode'}>
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <div className="basis-full">
            <Segmented
              label="Encode or decode"
              options={[
                { id: 'encode', label: 'Encode' },
                { id: 'decode', label: 'Decode' },
              ]}
              current={mode}
              onChange={setMode}
            />
          </div>
          {encoding ? (
            <TextField
              label="Text"
              value={plainRaw}
              onChange={setPlain}
              tone="plain"
              className="flex-[1_1_20rem]"
              maxLength={MAX_RLE_TEXT + 10}
              help={`Letters a to z, up to ${MAX_RLE_TEXT}. Digits are kept for the counts.`}
            />
          ) : (
            <TextField
              label="Code"
              value={codeRaw}
              onChange={setCode}
              tone="cipher"
              className="flex-[1_1_20rem]"
              maxLength={MAX_RLE_TEXT + 10}
              help="A count, then a letter, for each run: 3a2b1c."
            />
          )}
          <PresetRow presets={encoding ? ENCODE_PRESETS : DECODE_PRESETS} onPick={(preset) => (encoding ? setPlain(preset.text) : setCode(preset.text))} />
        </div>
        {input.error && <ErrorNote>{input.error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">Reading now</Swatch>
            <Swatch className="border border-done bg-key-soft">Same run</Swatch>
            <Swatch className="bg-done">Same letter</Swatch>
            <Swatch className="bg-swap">Different letter</Swatch>
            <Swatch className="bg-cipher">Written out</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Run-length encoding, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={rleSources} pseudocode={rlePseudocode} line={current ? current.line : -1} />}>
              <Strip {...rleStrip(trace, current)} />
              <StepNote>
                {current
                  ? current.note
                  : encoding
                    ? `Press play to read ${trace.input} from left to right, turning each run of one letter into a count and the letter.`
                    : `Press play to read ${trace.input} from left to right: each count says how many times to write the letter after it.`}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label={encoding ? 'Text length' : 'Code length'} value={inLength} />
                <Counter label={encoding ? 'Code so far' : 'Output so far'} value={current?.output.length ?? 0} />
                <Counter label={encoding ? 'Runs' : 'Pieces'} value={current?.bands.filter((band) => band.done).length ?? 0} />
                <Counter label="Code size ÷ text size, when done" value={`${Math.round((encoding ? outLength / inLength : inLength / outLength) * 100)}%`} />
              </CounterRow>
              {player.step === steps.length && (
                <p className="m-0 max-w-[72ch] text-base leading-relaxed text-ink-2">
                  {encoding
                    ? outLength < inLength
                      ? `${inLength} letters became ${outLength} characters. Long runs are where RLE pays off.`
                      : `${inLength} letters became ${outLength} characters: no saving at all. Every run of one letter costs two characters, so text without runs grows. Try the long-run examples.`
                    : rleEncode(trace.output) === trace.input
                      ? `The code of ${inLength} characters held ${outLength} letters. Encoding ${trace.output} again gives back ${trace.input}.`
                      : `The code of ${inLength} characters held ${outLength} letters. Encoding ${trace.output} again gives ${rleEncode(trace.output)}, not ${trace.input}: this code splits a run in two, which an encoder never does.`}
                </p>
              )}
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the input above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'A run is a stretch of the same letter repeated, like the aaaa in aaaab.',
          'To encode, read from the left. Count how far the current letter repeats, write the count and then the letter, and jump past the run.',
          'To decode, read the digits of a count, then the letter after them, and write that letter count times. Counts can have more than one digit, as in 12a.',
          'Nothing is lost: decoding always gives back exactly the text that went in. Compression that can be undone exactly is called lossless.',
          'The catch: a single letter becomes two characters, so text with few runs doubles in size. Real formats limit that cost, for example by storing short stretches without counts.',
          'RLE works well on pictures with large areas of one colour, such as fax pages, icons and simple drawings, and it is one stage of bigger schemes such as JPEG and bzip2.',
        ]}
      />
    </>
  );
}
