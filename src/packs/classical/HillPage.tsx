// The Hill cipher page: the key matrix (and, when decrypting, its cofactors
// and its inverse), then each block of the message multiplied by the matrix
// one row at a time.

import { useMemo, useState, type ReactNode } from 'react';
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
} from '../../components/ui';
import { letter } from '../../ciphers/util';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { HILL_MAX_LETTERS, HILL_PSEUDOCODE, parseHillKey, runHill, type HillMode, type HillStep, type HillTrace, type Matrix } from './hill';
import { hillSources } from './hillCode';
import { Box, Brackets, Examples, Prose, RowName, Sign, type Role } from './parts';
import { hillTrace } from './trace';

type Size = '2' | '3';

const STALLINGS_KEY = '17 17 5 21 18 21 2 2 19';

const PRESETS: { label: string; mode: HillMode; size: Size; key: string; text: string }[] = [
  { label: 'Textbook: "pay more money", 3 by 3 key', mode: 'encrypt', size: '3', key: STALLINGS_KEY, text: 'pay more money' },
  { label: 'Decrypt LNSHDLEWMTRW with the same key', mode: 'decrypt', size: '3', key: STALLINGS_KEY, text: 'LNSHDLEWMTRW' },
  { label: '2 by 2 key: "help"', mode: 'encrypt', size: '2', key: '3 3 2 5', text: 'help' },
  { label: 'A key written as a word: GYBNQKURP', mode: 'encrypt', size: '3', key: 'GYBNQKURP', text: 'act cat' },
  { label: 'A key that cannot be undone: 1 2 3 4', mode: 'encrypt', size: '2', key: '1 2 3 4', text: 'help' },
];

/** What the picture shows before the first step. */
const START = { cofactorsKnown: 0, inverseKnown: false, block: -1, rowsDone: 0 };

const minus = (n: number) => (n < 0 ? `−${-n}` : String(n));

/** A matrix between brackets, with a name above it. Cells without a value are drawn as empty slots. */
function MatrixView({
  name,
  values,
  size,
  cell,
}: {
  name: string;
  /** Leave out to draw every cell empty. */
  values?: Matrix;
  size: number;
  /** How to draw cell (r, c): lit, dimmed, or left out (not known yet). */
  cell?: (r: number, c: number) => { lit?: boolean; dim?: boolean; hidden?: boolean; role?: Role };
}) {
  const rows = Array.from({ length: size }, (_, i) => i);
  return (
    <div className="flex shrink-0 flex-col items-start gap-2">
      <RowName>{name}</RowName>
      <Brackets>
        <div className="flex flex-col gap-1">
          {rows.map((r) => (
            <div key={r} className="flex gap-1">
              {rows.map((c) => {
                const look = cell?.(r, c) ?? {};
                return (
                  <Box key={c} role={look.role ?? 'key'} lit={look.lit} dim={look.dim} size="lg">
                    {values && !look.hidden ? minus(values[r][c]) : undefined}
                  </Box>
                );
              })}
            </div>
          ))}
        </div>
      </Brackets>
    </div>
  );
}

/** The key, the determinant and (for decryption) the cofactors and the inverse key. */
function KeyBoard({ trace, step, view }: { trace: HillTrace; step: number; view: typeof START }) {
  const { size, mode } = trace;
  const cofactorAt = view.cofactorsKnown > 0 && !view.inverseKnown ? view.cofactorsKnown - 1 : -1;
  const [ci, cj] = cofactorAt >= 0 ? [Math.floor(cofactorAt / size), cofactorAt % size] : [-1, -1];
  const detKnown = step >= 1;
  const inverseChecked = step >= 2;

  return (
    <div
      className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4"
      role="group"
      aria-label="The key matrix, its determinant and its inverse"
    >
      <div className="flex w-max items-start gap-6">
        <MatrixView
          name="Key K"
          values={trace.key}
          size={size}
          cell={(r, c) => (cofactorAt >= 0 ? (r === ci || c === cj ? { dim: true } : { lit: true }) : {})}
        />
        {mode === 'decrypt' && trace.inverse && (
          <>
            <MatrixView
              name="Cofactors"
              values={trace.cofactors}
              size={size}
              cell={(r, c) => ({ role: 'bar', hidden: r * size + c >= view.cofactorsKnown, lit: r === ci && c === cj })}
            />
            <MatrixView name="Inverse key" values={view.inverseKnown ? trace.inverse : undefined} size={size} />
          </>
        )}
        <div className="flex min-w-64 flex-col gap-2">
          <RowName>Can this key be undone?</RowName>
          {detKnown ? (
            <div className="flex flex-col gap-1.5 font-mono text-base text-ink">
              <span>det K = {trace.detWorking}</span>
              <span>
                {minus(trace.det)} mod 26 = <span className="font-bold">{trace.detMod}</span>
              </span>
              {inverseChecked &&
                (trace.detInverse === null ? (
                  <span className="flex items-center gap-2">
                    <span className="rounded-sm border border-danger bg-danger-soft px-1.5">{trace.detMod} has no inverse mod 26</span>
                  </span>
                ) : (
                  <span className="flex flex-wrap items-center gap-2">
                    {trace.detMod} × {trace.detInverse} mod 26 = 1 <Tag>inverse {trace.detInverse}</Tag>
                  </span>
                ))}
            </div>
          ) : (
            <span className="text-sm text-muted">The determinant is worked out in the first step.</span>
          )}
        </div>
      </div>
    </div>
  );
}

/** The message cut into blocks, with the result filling in underneath. */
function BlockStrip({ trace, view }: { trace: HillTrace; view: typeof START }) {
  const { size, mode, input } = trace;
  const inRole: Role = mode === 'encrypt' ? 'plain' : 'cipher';
  const outRole: Role = mode === 'encrypt' ? 'cipher' : 'plain';
  const show = (ch: string, role: Role) => (role === 'cipher' ? ch.toUpperCase() : ch.toLowerCase());
  const count = input.length / size;

  return (
    <div className="flex flex-wrap gap-x-4 gap-y-3">
      {Array.from({ length: count }, (_, b) => {
        const letters = input.slice(b * size, b * size + size).split('');
        const done = b < view.block ? size : b === view.block ? view.rowsDone : 0;
        const block = trace.blocks[b];
        return (
          <div key={b} className="flex flex-col gap-1">
            <div className="flex h-5 items-center gap-2">
              <span className="text-sm text-muted">Block {b + 1}</span>
              {b === view.block && <Tag>now</Tag>}
            </div>
            <div className="flex gap-1">
              {letters.map((ch, i) => (
                <Box key={i} role={inRole} filled size="sm" lit={b === view.block}>
                  {show(ch, inRole)}
                </Box>
              ))}
            </div>
            <div className="flex gap-1">
              {letters.map((_, i) => (
                <Box key={i} role={outRole} filled size="sm">
                  {block && i < done ? show(letter(block.output[i]), outRole) : undefined}
                </Box>
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/** The matrix times the current block: letters, numbers, row sums and the letters they give. */
function ProductBoard({ trace, view, current }: { trace: HillTrace; view: typeof START; current?: HillStep }) {
  const { size, mode } = trace;
  const inRole: Role = mode === 'encrypt' ? 'plain' : 'cipher';
  const outRole: Role = mode === 'encrypt' ? 'cipher' : 'plain';
  const show = (n: number, role: Role) => (role === 'cipher' ? letter(n).toUpperCase() : letter(n));
  const block = view.block >= 0 ? trace.blocks[view.block] : undefined;
  const matrixKnown = mode === 'encrypt' || view.inverseKnown;
  const row = current?.kind === 'row' ? view.rowsDone - 1 : -1;
  const rows = Array.from({ length: size }, (_, i) => i);

  const column = (cells: (r: number) => ReactNode) => <div className="flex flex-col gap-1">{rows.map((r) => cells(r))}</div>;

  return (
    <div
      className="stage-grid scroll-thin overflow-x-auto rounded-xl border border-line p-4"
      role="group"
      aria-label="The matrix multiplied by the current block of the message"
    >
      <div className="flex w-max min-w-full flex-col gap-5">
        <BlockStrip trace={trace} view={view} />

        {/* The signs stretch to the full height and skip the 28px of names above the matrices, so they sit level with the middle row. */}
        <div className="flex items-end gap-3 border-t border-line pt-4">
          <MatrixView
            name={mode === 'decrypt' ? 'Inverse key' : 'Key K'}
            values={matrixKnown ? trace.used : undefined}
            size={size}
            cell={(r) => ({ lit: r === row })}
          />
          <div className="flex items-center self-stretch pt-7">
            <Sign>×</Sign>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-2">
            <RowName role={inRole}>Block</RowName>
            <div className="flex items-center gap-1.5">
              {column((r) => (
                <Box key={r} role={inRole} filled size="lg">
                  {block ? show(block.input[r], inRole) : undefined}
                </Box>
              ))}
              <Brackets>
                {column((r) => (
                  <Box key={r} role={inRole} size="lg" lit={row >= 0}>
                    {block ? block.input[r] : undefined}
                  </Box>
                ))}
              </Brackets>
            </div>
          </div>
          <div className="flex items-center self-stretch pt-7">
            <Sign>=</Sign>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-2">
            <RowName>Row sums</RowName>
            <Brackets>
              {column((r) => (
                <Box key={r} size="lg" lit={r === row}>
                  {block && r < view.rowsDone ? block.sums[r] : undefined}
                </Box>
              ))}
            </Brackets>
          </div>
          <div className="flex items-center self-stretch pt-7">
            <Sign>mod 26 =</Sign>
          </div>
          <div className="flex shrink-0 flex-col items-start gap-2">
            <RowName role={outRole}>Result</RowName>
            <div className="flex items-center gap-1.5">
              <Brackets>
                {column((r) => (
                  <Box key={r} role={outRole} size="lg" lit={r === row}>
                    {block && r < view.rowsDone ? block.output[r] : undefined}
                  </Box>
                ))}
              </Brackets>
              {column((r) => (
                <Box key={r} role={outRole} filled size="lg">
                  {block && r < view.rowsDone ? show(block.output[r], outRole) : undefined}
                </Box>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

/** The sum for the row being multiplied, written out in full. */
function RowWorking({ trace, view, current }: { trace: HillTrace; view: typeof START; current?: HillStep }) {
  const block = view.block >= 0 ? trace.blocks[view.block] : undefined;
  const row = current?.kind === 'row' ? view.rowsDone - 1 : -1;
  return (
    <Panel title="This row" hint={row >= 0 ? `row ${row + 1} of block ${view.block + 1}` : undefined}>
      {block && row >= 0 ? (
        <div className="scroll-thin flex flex-col gap-1 overflow-x-auto font-mono text-lg leading-snug whitespace-nowrap text-ink">
          <span>
            {trace.used[row].map((value, c) => `${value}×${block.input[c]}`).join(' + ')} = {block.sums[row]}
          </span>
          <span>
            {block.sums[row]} = {Math.floor(block.sums[row] / 26)} × 26 + <span className="font-bold">{block.output[row]}</span>
          </span>
        </div>
      ) : (
        <p className="m-0 text-sm text-muted">The sum for each row is written out here as it is worked.</p>
      )}
    </Panel>
  );
}

/** Two blocks that a broken key sends to the same place. */
function Collision({ trace }: { trace: HillTrace }) {
  const hit = trace.collision;
  if (!hit) return null;
  return (
    <Panel title="Why that matters" hint="two messages, one ciphertext">
      <div className="flex flex-col gap-2">
        {[hit.first, hit.second].map((text) => (
          <div key={text} className="flex items-center gap-2">
            <div className="flex gap-1">
              {text.split('').map((ch, i) => (
                <Box key={i} role="plain" filled size="sm">
                  {ch}
                </Box>
              ))}
            </div>
            <Sign>encrypts to</Sign>
            <div className="flex gap-1">
              {hit.result.split('').map((ch, i) => (
                <Box key={i} role="cipher" filled size="sm">
                  {ch}
                </Box>
              ))}
            </div>
          </div>
        ))}
      </div>
    </Panel>
  );
}

export function HillPage() {
  const [mode, setMode] = useState<HillMode>('encrypt');
  const [size, setSize] = useState<Size>('3');
  const [keyText, setKeyText] = useState(STALLINGS_KEY);
  const [text, setText] = useState('pay more money');

  const result = useMemo(() => runHill(text, keyText, Number(size), mode), [text, keyText, size, mode]);
  const trace = result.trace;
  const steps = trace?.steps ?? [];
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const view = current ?? START;
  // The same steps as the player, written out as text.
  const log = useMemo(() => (trace ? hillTrace('hill-cipher', trace) : undefined), [trace]);

  const lettersOut = trace ? Math.max(0, view.block) * trace.size + view.rowsDone : 0;
  const stuck = trace !== undefined && trace.inverse === null;

  return (
    <>
      <PageHeader
        tags={['Cryptography', 'Polyalphabetic substitution']}
        title="Hill cipher"
        summary="The message is cut into blocks of two or three letters, and each block is multiplied by a key matrix, modulo 26. Every letter of a block changes every letter of the result, which hides the letter counts that break simpler ciphers."
        simplified="Keys are limited to 2 by 2 and 3 by 3 and messages to 24 letters, so every block fits on the page. The Hill cipher is not secure at any size: a few known blocks of plaintext give away the key."
        stats={[
          { label: 'Block', value: '2 or 3 letters' },
          { label: 'Key', value: 'n × n matrix' },
          { label: 'Usable 2 by 2 keys', value: '157,248' },
          { label: 'Broken by', value: 'Known plaintext' },
          { label: 'Year', value: '1929' },
        ]}
      />

      <Card title="Message and key">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Direction</span>
            <Segmented
              label="Direction"
              current={mode}
              onChange={setMode}
              options={[
                { id: 'encrypt', label: 'Encrypt' },
                { id: 'decrypt', label: 'Decrypt' },
              ]}
            />
          </div>
          <div>
            <span className="mb-1.5 block text-sm font-medium text-ink">Key size</span>
            <Segmented
              label="Key size"
              current={size}
              onChange={(next) => {
                setSize(next);
                // A key typed for the other size cannot fit, so start from a working key of the new size.
                if (!parseHillKey(keyText, Number(next)).key) setKeyText(next === '2' ? '3 3 2 5' : STALLINGS_KEY);
              }}
              options={[
                { id: '2', label: '2 by 2' },
                { id: '3', label: '3 by 3' },
              ]}
            />
          </div>
          <TextField
            label="Key matrix, row by row"
            tone="key"
            value={keyText}
            onChange={setKeyText}
            className="min-w-0 flex-1 basis-64"
            help={`${Number(size) ** 2} numbers from 0 to 25, or ${Number(size) ** 2} letters (a = 0, z = 25).`}
          />
          <TextField
            label={mode === 'encrypt' ? 'Plaintext' : 'Ciphertext'}
            tone={mode === 'encrypt' ? 'plain' : 'cipher'}
            value={text}
            onChange={setText}
            className="min-w-0 flex-1 basis-64"
            help={`Up to ${HILL_MAX_LETTERS} letters. Spaces and punctuation are dropped.`}
          />
        </div>
        {result.error && <ErrorNote>{result.error}</ErrorNote>}
        <Examples>
          {PRESETS.map((preset) => (
            <PresetButton
              key={preset.label}
              onClick={() => {
                setMode(preset.mode);
                setSize(preset.size);
                setKeyText(preset.key);
                setText(preset.text);
              }}
            >
              {preset.label}
            </PresetButton>
          ))}
        </Examples>
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Plaintext</Swatch>
            <Swatch className="bg-cipher">Ciphertext</Swatch>
            <Swatch className="bg-key">Key matrix</Swatch>
            <Swatch className="bg-compare">Being worked on</Swatch>
            <Swatch className="bg-danger">No inverse</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Hill cipher, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />

            <SimLayout code={<CodePanel sources={hillSources} pseudocode={HILL_PSEUDOCODE} line={current ? current.line : -1} />}>
              <KeyBoard trace={trace} step={player.step} view={view} />
              {!stuck && <ProductBoard trace={trace} view={view} current={current} />}

              <StepNote error={current?.error}>
                {current
                  ? current.note
                  : 'Press play, or step forward. The key is checked first, then each block of the message is multiplied by the matrix one row at a time.'}
              </StepNote>
              {log && <StepLog trace={log} player={player} />}

              {stuck ? (
                current?.kind === 'stuck' && <Collision trace={trace} />
              ) : (
                <RowWorking trace={trace} view={view} current={current} />
              )}

              <CounterRow>
                <Counter label="Blocks" value={trace.input.length / trace.size} />
                <Counter label="Letters worked out" value={`${lettersOut} of ${trace.input.length}`} />
                <Counter label="Determinant mod 26" value={player.step >= 1 ? trace.detMod : '?'} />
                <Counter label="Its inverse" value={player.step >= 2 ? (trace.detInverse ?? 'none') : '?'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the message or the key above to see the steps.</p>
        )}
      </Card>

      <Card title="Which keys work, and how the cipher is broken" bodyClassName="grid gap-6 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-3">
          <h3 className="m-0 text-base font-semibold text-ink">A key must have an inverse</h3>
          <Prose>
            The receiver undoes the key by multiplying with its inverse matrix. That inverse exists only when the
            determinant has an inverse modulo 26, which means it shares no factor with 26. Since 26 = 2 × 13, the
            determinant must be odd and must not be a multiple of 13.
          </Prose>
          <div className="scroll-thin overflow-x-auto">
            <div className="flex w-max gap-1" role="img" aria-label="The numbers 0 to 25, with those that have an inverse modulo 26 marked">
              {Array.from({ length: 26 }, (_, d) => {
                const good = d % 2 === 1 && d !== 13;
                const mine = trace !== undefined && player.step >= 1 && trace.detMod === d;
                return (
                  <Box key={d} role={good ? 'key' : 'bar'} filled={good} size="sm" lit={mine} dim={!good && !mine}>
                    {d}
                  </Box>
                );
              })}
            </div>
          </div>
          <p className="m-0 text-sm text-muted">
            Green: a determinant that works. The outlined number is the determinant of the key above, once the first step has found it.
          </p>
        </div>
        <div className="flex flex-col gap-3">
          <h3 className="m-0 text-base font-semibold text-ink">Known plaintext breaks it</h3>
          <Prose>
            Counting letters does not help against this cipher, but its neatness is its weakness. Every result is a
            plain sum of key numbers times message numbers. An attacker who knows a few blocks of a message and their
            ciphertext can write those sums down as equations and solve them for the key: two blocks are enough for a
            2 by 2 key, three for a 3 by 3 key.
          </Prose>
          <Prose>
            Modern ciphers keep the idea of mixing a whole block at once, but add steps that are not simple sums, so the equations cannot be solved this way.
          </Prose>
        </div>
      </Card>

      <HowItWorks
        steps={[
          'Write each letter as a number: a = 0, b = 1, up to z = 25.',
          'Choose a square key matrix of numbers. Check its determinant: it must be odd and not a multiple of 13, or the message can never be recovered.',
          'Cut the message into blocks as long as the matrix is wide. Fill the last block with x if it is short.',
          'Multiply the matrix by each block. Each row gives one sum, and each sum is reduced modulo 26 to give one ciphertext letter.',
          'To decrypt, build the inverse matrix: take the cofactors, flip them over the diagonal, and multiply by the inverse of the determinant modulo 26.',
          'Multiply each ciphertext block by the inverse matrix in the same way. The plaintext blocks come back.',
        ]}
      />
    </>
  );
}
