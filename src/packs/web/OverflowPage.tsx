// The buffer overflow page: the stack frame of check_password drawn as rows of
// bytes with pretend addresses, filled one byte per step by the copy, then the
// canary check and the return that may go somewhere it should not.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  Panel,
  PresetButton,
  Segmented,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
  cx,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import {
  BUFFER_SIZE,
  CODE_END,
  CODE_START,
  MAX_INPUT,
  OPEN_VAULT,
  RETURN_TO,
  REGION_NAME,
  byteHex,
  hex,
  readAddress,
  runOverflow,
  type CopyMode,
  type OverflowStep,
  type OverflowTrace,
  type Region,
} from './overflow';
import { boundedPseudocode, boundedSources, uncheckedPseudocode, uncheckedSources } from './overflowCode';
import { CodeCompare, SwitchField } from './shared';
import { overflowStart, overflowTrace } from './trace';

const PRESETS = [
  { label: 'The right password', input: 'tulip42' },
  { label: 'A wrong password', input: 'hello' },
  { label: 'Eight letters: one zero too many', input: 'password' },
  { label: 'The password plus extra letters', input: 'tulip42xyz' },
  { label: 'A long input', input: 'AAAAAAAAAAAAAAAAAAAAAAAAAAAA' },
  { label: 'Aimed at open_vault', input: 'AAAAAAAABBBBBBBBRA@' },
];

const START_NOTE = 'Press play, or step forward, to watch the input go into buf one byte at a time, and then the function return.';

// Written out in full so Tailwind can see the class names.
const regionStrip: Record<Region, string> = {
  buffer: 'border-l-plain',
  canary: 'border-l-key',
  frame: 'border-l-violet',
  return: 'border-l-cyan',
  caller: 'border-l-bar',
};
const regionSwatch: Record<Region, string> = {
  buffer: 'bg-plain',
  canary: 'bg-key',
  frame: 'bg-violet',
  return: 'bg-cyan',
  caller: 'bg-bar',
};

/** Where an address in the return slot leads. */
function destination(value: number): string {
  if (value === RETURN_TO) return 'back into main';
  if (value === OPEN_VAULT) return 'open_vault';
  if (value >= CODE_START && value < CODE_END) return 'the middle of some code';
  return 'no code here';
}

/** The words beside one part of the frame: what it holds now. */
function regionValue(region: Region, bytes: number[], step: OverflowStep, filled: boolean): string {
  if (region === 'buffer') {
    if (!filled) return 'leftovers from earlier';
    const zero = bytes.indexOf(0);
    const text = String.fromCharCode(...bytes.slice(0, zero === -1 ? BUFFER_SIZE : zero));
    return zero === -1 ? `"${text}", no zero inside` : `"${text}"`;
  }
  if (region === 'canary') return step.canary === 'damaged' ? 'damaged' : step.canary === 'intact' ? 'matches its copy' : 'secret random value';
  if (region === 'frame') return readAddress(bytes);
  if (region === 'return') {
    const address = readAddress(bytes);
    return `${address}: ${destination(parseInt(address.slice(2), 16))}`;
  }
  return 'their own data';
}

/** The stack frame as rows of 8 bytes, highest address at the top. */
export function Memory({ trace, step }: { trace: OverflowTrace; step: OverflowStep }) {
  const { layout } = trace;
  const regions = (Object.keys(layout.start) as Region[]).sort((a, b) => layout.start[b]! - layout.start[a]!);
  return (
    <div className="scroll-thin overflow-x-auto">
      {/* The cells share the width, from about 27px (beside the code on a 1280-pixel screen) up to 3rem. Narrower than that, the frame scrolls. */}
      <div className="flex min-w-[21rem] flex-col gap-2" role="group" aria-label="The stack frame of check_password, one box per byte">
        {regions.map((region) => {
          const from = layout.start[region]!;
          const size = region === 'caller' ? 16 : 8;
          const bytes = step.memory.slice(from, from + size);
          const changed = bytes.some((byte, i) => byte !== layout.original[from + i]);
          const filled = step.written.slice(from, from + size).some(Boolean);
          const final = step.final === true;
          const tone =
            region === 'canary' && step.canary === 'damaged'
              ? 'border-danger'
              : final && region === 'return'
                ? changed
                  ? 'border-danger'
                  : 'border-done'
                : step.focus === region
                  ? 'border-compare'
                  : region === 'canary' && step.canary === 'intact'
                    ? 'border-done'
                    : 'border-line';
          // Rows of the same part are drawn top-down from the higher address.
          const rows = size === 16 ? [from + 8, from] : [from];
          return (
            <div key={region} className={cx('rounded-lg border-2 border-l-8 bg-surface px-2 py-2 transition-colors duration-200', tone, regionStrip[region])}>
              {/* The name and the value sit on two lines of their own, so a longer value never pushes the rows below down. */}
              <p className="m-0 flex items-center gap-2 text-sm">
                <span aria-hidden="true" className={cx('h-3 w-3 rounded-sm', regionSwatch[region])} />
                <span className="font-semibold text-ink">{region === 'buffer' ? 'buf, 8 bytes' : REGION_NAME[region]}</span>
                {region !== 'buffer' && changed && <Tag>changed</Tag>}
              </p>
              <p className="m-0 mb-1.5 truncate font-mono text-sm text-ink-2">{regionValue(region, bytes, step, filled)}</p>
              <div className="flex flex-col gap-1">
                {rows.map((rowStart) => (
                  <div key={rowStart} className="flex items-center gap-2">
                    <span className="w-14 shrink-0 font-mono text-sm text-ink-2">{hex(layout.base + rowStart)}</span>
                    <div className="grid max-w-[25rem] flex-1 grid-cols-8 gap-1">
                      {Array.from({ length: 8 }, (_, offset) => {
                        const index = rowStart + offset;
                        const byte = step.memory[index];
                        const now = step.at === index;
                        const written = step.written[index];
                        const outside = layout.cells[index] !== 'buffer';
                        return (
                          <span
                            key={index}
                            className={cx(
                              'flex h-12 min-w-0 flex-col items-center justify-center rounded-md border-2 font-mono leading-tight transition-colors duration-200',
                              now
                                ? 'border-compare bg-compare text-on-signal'
                                : !written
                                  ? 'border-line-strong bg-raised text-ink'
                                  : outside
                                    ? 'border-danger bg-danger-soft text-ink'
                                    : 'border-plain bg-plain-soft text-ink',
                            )}
                          >
                            <span className="text-base font-semibold">{byteHex(byte)}</span>
                            <span className="min-h-4 text-xs">{written && byte >= 0x20 && byte < 0x7f ? String.fromCharCode(byte) : written && byte === 0 ? 'end' : ''}</span>
                          </span>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** The few addresses of the pretend program's code that matter, with the return target marked once it is used. */
export function CodeMap({ trace, step }: { trace: OverflowTrace; step: OverflowStep }) {
  const returning = step.phase === 'return';
  const from = trace.layout.start.return!;
  // The text form keeps every digit: numbers this large lose their last digits in JavaScript.
  const targetText = readAddress(step.memory.slice(from, from + 8));
  const target = parseInt(targetText.slice(2), 16);
  const entries = [
    { address: 0x401136, name: 'main starts' },
    { address: RETURN_TO, name: 'main, just after the call' },
    { address: OPEN_VAULT, name: 'open_vault starts' },
  ];
  const known = entries.some((entry) => entry.address === target);
  return (
    <ul className="m-0 grid list-none gap-1.5 p-0">
      {entries.map((entry) => {
        const here = returning && entry.address === target;
        return (
          <li
            key={entry.address}
            className={cx(
              'flex items-center justify-between gap-3 rounded-md border-2 px-3 py-1.5 transition-colors duration-200',
              here ? (entry.address === RETURN_TO ? 'border-done' : 'border-danger') : 'border-line',
            )}
          >
            <span className="font-mono text-sm font-semibold text-ink">{hex(entry.address)}</span>
            <span className="text-sm text-ink-2">{entry.name}</span>
          </li>
        );
      })}
      {returning && !known && (
        <li className="flex items-center justify-between gap-3 rounded-md border-2 border-danger px-3 py-1.5">
          <span className="font-mono text-sm font-semibold break-all text-ink">{targetText}</span>
          <span className="text-sm text-ink-2">{destination(target)}</span>
        </li>
      )}
    </ul>
  );
}

export function OverflowPage() {
  const [input, setInput] = useState(PRESETS[5].input);
  const [mode, setMode] = useState<CopyMode>('unchecked');
  const [canary, setCanary] = useState(false);

  const { trace, error } = useMemo(() => runOverflow(input, mode, canary), [input, mode, canary]);
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? overflowTrace(trace) : undefined), [trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const start = useMemo<OverflowStep>(() => overflowStart(canary), [canary]);
  const shown = current ?? start;
  const done = current?.final === true;
  const outcome = trace?.outcome;
  const hijacked = done && (outcome?.kind === 'hijacked' || outcome?.kind === 'crashed');
  const writtenCount = shown.written.filter(Boolean).length;
  const pastCount = trace ? shown.written.filter((was, i) => was && trace.layout.cells[i] !== 'buffer').length : 0;
  const returnFrom = trace?.layout.start.return ?? 0;
  const returnChanged = trace !== undefined && shown.memory.slice(returnFrom, returnFrom + 8).some((byte, i) => byte !== trace.layout.original[returnFrom + i]);

  return (
    <>
      <PageHeader
        tags={['Security', 'Memory safety']}
        title="Buffer overflow"
        aka="buffer overrun, stack smashing"
        summary="C copies as many bytes as it is given, even into a buffer too small to hold them. The extra bytes land on whatever sits next to it, including the address the function returns to."
        simplified="The program and its memory are pretend: the addresses are small and made up so they can be read, and no machine code runs. Randomised addresses and stacks that cannot hold code, which real systems add, are left out of the picture."
        stats={[
          { label: 'Weakness', value: 'CWE-121' },
          { label: 'Famous case', value: 'Morris worm, 1988' },
          { label: 'Classic culprits', value: 'gets, strcpy' },
          { label: 'Fix', value: 'Bounds checks' },
        ]}
      />

      <Card title="A password check in a pretend C program" subtitle="check_password copies what you type into an 8-byte buffer called buf. The password is tulip42.">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="What you type"
            value={input}
            onChange={setInput}
            maxLength={MAX_INPUT + 10}
            className="min-w-0 flex-1 basis-72"
            help={`Up to ${MAX_INPUT} characters. Each character is one byte, and a zero byte is added at the end, as C does.`}
          />
          <SwitchField label="How the input is copied" help="The second choice is the defence: the copy stops at the end of buf.">
            <Segmented
              label="How the input is copied"
              current={mode}
              onChange={setMode}
              options={[
                { id: 'unchecked', label: 'Unchecked copy' },
                { id: 'bounded', label: 'Bounds-checked copy' },
              ]}
            />
          </SwitchField>
          <SwitchField label="Stack canary" help="A random value the compiler puts above buf and checks before the function returns.">
            <Segmented
              label="Stack canary"
              current={canary ? 'on' : 'off'}
              onChange={(id) => setCanary(id === 'on')}
              options={[
                { id: 'off', label: 'Off' },
                { id: 'on', label: 'On' },
              ]}
            />
          </SwitchField>
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
        <div className="mt-5 border-t border-line pt-4">
          <p className="m-0 mb-2 text-sm font-medium text-ink-2">Try an input</p>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((preset) => (
              <PresetButton key={preset.label} onClick={() => setInput(preset.input)}>
                {preset.label}
              </PresetButton>
            ))}
          </div>
        </div>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">This step</Swatch>
            <Swatch className="bg-plain">Input inside buf</Swatch>
            <Swatch className="bg-danger">Written past the end</Swatch>
            <Swatch className="bg-key">Canary, or safe</Swatch>
            <Swatch className="bg-violet">Saved frame pointer</Swatch>
            <Swatch className="bg-cyan">Return address</Swatch>
            <Swatch className="bg-bar">main's variables</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Buffer overflow, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout
              code={
                <CodePanel
                  sources={mode === 'unchecked' ? uncheckedSources : boundedSources}
                  pseudocode={mode === 'unchecked' ? uncheckedPseudocode : boundedPseudocode}
                  line={shown.line}
                />
              }
            >
              <div className="stage-grid min-w-0 rounded-xl border border-line p-3">
                <p className="m-0 mb-3 max-w-[72ch] text-sm text-ink-2">
                  Higher addresses are at the top. The copy fills buf from left to right, then carries on into the row above it.
                </p>
                <Memory trace={trace} step={shown} />
              </div>

              <StepNote error={hijacked}>{current ? current.note : START_NOTE}</StepNote>
              {log && <StepLog trace={log} player={player} />}

              <div className="grid min-w-0 gap-4 lg:grid-cols-2 xl:grid-cols-1 2xl:grid-cols-2">
                <Panel title="The program's code" hint="pretend addresses">
                  <CodeMap trace={trace} step={shown} />
                </Panel>
                <Panel title="What the program prints">
                  <p className={cx('m-0 text-base break-all', done ? 'font-mono font-semibold text-ink' : 'text-muted')}>
                    {done ? trace.output : 'Nothing yet: check_password is still running.'}
                  </p>
                  {done && (outcome?.kind === 'refused' || outcome?.kind === 'accepted') && outcome.frameDamaged && (
                    <p className="m-0 mt-2 text-sm text-ink-2">main's frame pointer now reads the wrong place, so trouble follows later.</p>
                  )}
                </Panel>
              </div>

              <CounterRow>
                <Counter label="Bytes written" value={writtenCount} />
                <Counter label="Past the end of buf" value={pastCount} />
                <Counter label="Return address" value={returnChanged ? 'changed' : 'intact'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Change the input above to see the steps.</p>
        )}
      </Card>

      <CodeCompare
        title="The bug and the fix, side by side"
        subtitle="The same copy, with and without a check on the end of buf."
        versions={[
          {
            title: 'Vulnerable: nothing stops the copy at the end of buf',
            note: 'In C the loop writes past buf into whatever lies above it, as strcpy and gets do. Python and Java stop it with an error instead, and so does C++ with at().',
            sources: uncheckedSources,
            safe: false,
          },
          {
            title: 'Fixed: the copy stops at the end of buf',
            note: 'At most 7 characters go in, and a zero always ends the text. In C, snprintf(buf, sizeof buf, "%s", input) does the same in one call.',
            sources: boundedSources,
            safe: true,
          },
        ]}
      />

      <HowItWorks
        steps={[
          "A function's local variables live on the stack, right next to the program's own bookkeeping: the caller's saved frame pointer, which marks where the caller's variables are, and the return address, the place in the caller to jump back to.",
          'C never checks an array index. A copy that runs until the input ends writes past the end of a short buffer, into whatever lies above it.',
          'Overwriting the return address changes where the function goes when it returns. Random bytes crash the program. Carefully chosen bytes send it to code the attacker picked.',
          'A bounds-checked copy stops at the end of the buffer. In C that means functions that are told the size of the buffer, such as snprintf, instead of strcpy and gets.',
          'A stack canary is a random value the compiler places between the local variables and the return address, and checks just before returning. An overflow that reaches the return address tramples the canary first, so the program stops instead.',
          'Canaries, stacks that cannot hold code and randomised addresses make attacks harder, but they do not remove the bug. Languages such as Python, Java and Rust check every index, so the overflow cannot happen at all.',
        ]}
      />
    </>
  );
}
