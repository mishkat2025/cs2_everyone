// The Huffman coding page: the message and its letter counts, the forest of
// trees in the priority queue joining into one code tree, the code table,
// the encoded bits coloured per letter, and decoding by walking the tree.

import { motion } from 'motion/react';
import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, HowItWorks, Legend, PageHeader, Panel, SimLayout, StepNote, Swatch, TextField, cx } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { MAX_MESSAGE, MAX_SYMBOLS, checkMessage, depthOf, fixedWidth, huffmanPseudocode, layoutForest, runHuffman, show, type HuffNode, type HuffStep, type HuffTrace } from './huffman';
import { huffmanSources } from './huffmanCode';
import { Board, Box, PresetRow, SvgTag } from './parts';
import { huffmanTrace } from './trace';

export const HUFFMAN_SUMMARY =
  'Gives common letters short codes and rare ones long codes, built by joining the two rarest letters again and again. No code starts another, so the bits need no gaps.';

export const PRESETS = [
  { label: 'abracadabra', message: 'abracadabra' },
  { label: 'One letter is most of it', message: 'aaaaaaaaaaaabbbcd' },
  { label: 'Every letter equally often', message: 'abcdefgh' },
  { label: 'With spaces', message: 'she sells sea shells' },
  { label: 'mississippi', message: 'mississippi' },
];

const NO_STEPS: HuffStep[] = [];

// Each letter's bits get one of these backgrounds, in turn. The letter is
// also written above its bits, so the colour is only a help to the eye.
const letterTone = [
  'border-plain bg-plain-soft',
  'border-cipher bg-cipher-soft',
  'border-violet bg-violet-soft',
  'border-cyan bg-cyan-soft',
];

const GLIDE = { duration: 0.4, ease: 'easeInOut' } as const;
const RADIUS = 19;
const LEVEL = 66;
const COLUMN = 66;

/** The trees of the priority queue, drawn side by side, lightest first. */
function Forest({ trace, step }: { trace: HuffTrace; step: HuffStep | undefined }) {
  const { nodes } = trace;
  const made = step?.made ?? 0;
  const queue = step?.queue ?? [];
  const places = layoutForest(nodes, queue);
  const columns = trace.symbols.length;
  const width = Math.max(560, columns * COLUMN);
  const offset = (width - columns * COLUMN) / 2;
  const height = depthOf(nodes, trace.root) * LEVEL + RADIUS * 2 + 64;
  const x = (column: number) => offset + (column + 0.5) * COLUMN;
  const y = (depth: number) => 34 + RADIUS + depth * LEVEL;
  const onPath = new Set(step?.path ?? []);
  const picked = new Set(step?.picked ?? []);

  const fillOf = (node: HuffNode) => {
    if (onPath.has(node.id)) return 'var(--done)';
    if (picked.has(node.id)) return 'var(--compare)';
    if (node.id === step?.fresh) return 'var(--swap)';
    return node.symbol !== undefined ? 'var(--plain)' : 'var(--raised)';
  };

  const live = nodes.slice(0, made).filter((node) => places.has(node.id));
  const label =
    made === 0
      ? 'The forest is empty: no trees yet.'
      : `${queue.length} tree${queue.length === 1 ? '' : 's'} in the queue, lightest first: ${queue.map((id) => nodes[id].weight).join(', ')}.`;

  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block w-full min-w-[34rem]" role="img" aria-label={label}>
      {made === 0 && (
        <text x={width / 2} y={height / 2} textAnchor="middle" fontFamily="var(--font-sans)" fontSize={16} fill="var(--muted)">
          The trees appear here once the letters are counted.
        </text>
      )}
      {live.map((node) =>
        [node.left, node.right].map((child, side) => {
          if (child === undefined) return null;
          const from = places.get(node.id)!;
          const to = places.get(child)!;
          const walked = onPath.has(node.id) && onPath.has(child);
          const mx = (x(from.column) + x(to.column)) / 2 + (side === 0 ? -9 : 9);
          const my = (y(from.depth) + y(to.depth)) / 2 - 4;
          return (
            <g key={`edge-${child}`}>
              <motion.line
                initial={false}
                animate={{ x1: x(from.column), y1: y(from.depth), x2: x(to.column), y2: y(to.depth) }}
                transition={GLIDE}
                stroke={walked ? 'var(--done)' : 'var(--line-strong)'}
                strokeWidth={walked ? 4.5 : 2}
                style={{ transition: 'stroke 0.2s' }}
              />
              <motion.text
                initial={false}
                animate={{ x: mx, y: my }}
                transition={GLIDE}
                textAnchor="middle"
                dominantBaseline="central"
                fontFamily="var(--font-mono)"
                fontSize={14}
                fontWeight={700}
                fill={walked ? 'var(--ink)' : 'var(--muted)'}
              >
                {side}
              </motion.text>
            </g>
          );
        }),
      )}
      {live.map((node) => {
        const place = places.get(node.id)!;
        const fill = fillOf(node);
        const onFill = fill !== 'var(--raised)';
        const queueAt = queue.indexOf(node.id);
        return (
          <motion.g key={`node-${node.id}`} initial={false} animate={{ x: x(place.column), y: y(place.depth) }} transition={GLIDE}>
            {queueAt >= 0 && queue.length > 1 && <SvgTag x={0} y={-RADIUS - 15} text={`${queueAt + 1}`} />}
            <circle r={RADIUS} fill={fill} stroke="var(--line-strong)" strokeWidth={1.5} style={{ transition: 'fill 0.2s' }} />
            <text textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={node.symbol !== undefined ? 18 : 15} fontWeight={700} fill={onFill ? 'var(--on-signal)' : 'var(--ink)'}>
              {node.symbol !== undefined ? show(node.symbol) : node.weight}
            </text>
            {node.symbol !== undefined && (
              <text y={RADIUS + 15} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
                {node.weight}
              </text>
            )}
          </motion.g>
        );
      })}
    </svg>
  );
}

/** The message as a row of letter boxes, with the ones this step looks at lit. */
function Letters({ letters, marks, tone }: { letters: string[]; marks: number[]; tone: 'current' | 'done' }) {
  const lit = new Set(marks);
  return (
    <div className="flex flex-wrap gap-1.5">
      {letters.map((letter, i) => (
        <Box key={i} tone={lit.has(i) ? tone : 'idle'} sub={i}>
          {show(letter)}
        </Box>
      ))}
    </div>
  );
}

export function HuffmanPage() {
  const [message, setMessage] = useState(PRESETS[0].message);
  const error = checkMessage(message);
  const trace = useMemo(() => (error ? undefined : runHuffman(message)), [message, error]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const log = useMemo(() => (trace ? huffmanTrace(trace) : undefined), [trace]);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const letters = trace ? [...trace.message] : [];
  const plainBits = letters.length * 8;
  const fixedBits = trace ? letters.length * fixedWidth(trace.symbols.length) : 0;
  const encoded = current?.encoded ?? false;
  const decoding = current?.decoding;
  const decoded = current?.decoded ?? 0;

  // Where each letter's bits start in the encoded message.
  const groups = useMemo(() => {
    if (!trace) return [];
    let at = 0;
    return [...trace.message].map((letter) => {
      const symbol = trace.symbols.indexOf(letter);
      const code = trace.codes[symbol];
      const group = { letter, symbol, code, from: at };
      at += code.length;
      return group;
    });
  }, [trace]);

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Greedy']}
        title="Huffman coding"
        aka="Huffman code, optimal prefix code"
        summary={HUFFMAN_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(n log n)' },
          { label: 'Codes', value: 'prefix-free' },
          { label: 'Result', value: 'shortest possible' },
          { label: 'Invented', value: '1952, D. Huffman' },
          { label: 'Best = average = worst (n letters, k different)', value: 'O(n + k log k)' },
          { label: 'Extra space', value: 'O(k)' },
        ]}
      />

      <Card title="Message">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Message to compress"
            value={message}
            onChange={setMessage}
            tone="plain"
            className="flex-1 basis-80"
            maxLength={MAX_MESSAGE + 8}
            help={`Up to ${MAX_MESSAGE} characters and ${MAX_SYMBOLS} different ones. Capitals and small letters count as different; a space is shown as ␣.`}
          />
          <PresetRow presets={PRESETS} onPick={(preset) => setMessage(preset.message)} />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-plain">Letter (leaf)</Swatch>
            <Swatch className="border border-line-strong bg-raised">Joined node</Swatch>
            <Swatch className="bg-compare">Looked at now: letters, the two lightest trees</Swatch>
            <Swatch className="bg-swap">Just joined</Swatch>
            <Swatch className="bg-done">Path being read</Swatch>
            <Swatch className="bg-cipher">Letter just decoded</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Huffman coding, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={huffmanSources} pseudocode={huffmanPseudocode} line={current ? current.line : -1} />}>
              <Panel title="Message" hint={`${letters.length} characters`}>
                <div className="scroll-thin overflow-x-auto pb-1">
                  <Letters letters={letters} marks={current?.marks ?? []} tone={current?.kind === 'decode' ? 'done' : 'current'} />
                </div>
              </Panel>

              <Board caption="Each tree is labelled with its place in the priority queue, 1 being the lightest. A leaf shows its letter with its count under it; a joined node shows the total count of the letters below it. Going left adds a 0 to a code, going right a 1.">
                <Forest trace={trace} step={current} />
              </Board>

              <StepNote>{current ? current.note : 'Press play to count the letters, build the code tree from the two lightest trees at a time, then encode and decode the message.'}</StepNote>
              {log && <StepLog trace={log} player={player} />}

              <div className="grid gap-4 xl:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
                <Panel title="Code table" hint={current && current.coded > 0 ? 'count × length = bits' : undefined}>
                  <table className="w-full border-collapse font-mono text-sm">
                    <thead>
                      <tr className="text-left font-sans text-muted">
                        <th className="py-1 pr-3 font-medium">Letter</th>
                        <th className="py-1 pr-3 font-medium">Count</th>
                        <th className="py-1 pr-3 font-medium">Code</th>
                        <th className="py-1 font-medium">Bits</th>
                      </tr>
                    </thead>
                    <tbody>
                      {trace.symbols.map((symbol, i) => {
                        const counted = (current?.counted ?? 0) > i;
                        const coded = (current?.coded ?? 0) > i;
                        const now = current?.kind === 'code' ? current.coded - 1 === i : current?.kind === 'count' ? current.counted - 1 === i : false;
                        return (
                          <tr key={symbol} className={cx('border-t border-line transition-colors duration-200', now && 'bg-accent-soft')}>
                            <td className="py-1.5 pr-3 text-base font-semibold text-ink">{counted ? show(symbol) : '\u00a0'}</td>
                            <td className="py-1.5 pr-3 text-ink-2">{counted ? trace.counts[i] : ''}</td>
                            <td className="py-1.5 pr-3 font-semibold text-ink">{coded ? trace.codes[i] : ''}</td>
                            <td className="py-1.5 text-ink-2">{coded ? trace.counts[i] * trace.codes[i].length : ''}</td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </Panel>

                <Panel title="Encoded message" hint={encoded ? `${trace.bits.length} bits` : undefined}>
                  {encoded ? (
                    <div className="flex flex-wrap gap-1.5" aria-label={`The message in bits: ${trace.bits}`}>
                      {groups.map((group, i) => {
                        const now = decoding?.index === i;
                        const done = decoding !== undefined && i < decoded;
                        return (
                          <span key={i} className="flex flex-col items-center gap-0.5">
                            <span className="font-mono text-sm text-muted">{show(group.letter)}</span>
                            <span
                              className={cx(
                                'rounded-md border px-1.5 py-0.5 font-mono text-base font-semibold tracking-normal text-ink transition-colors duration-200',
                                now ? 'border-compare bg-compare text-on-signal' : letterTone[group.symbol % letterTone.length],
                                done && !now && 'opacity-60',
                              )}
                            >
                              {group.code}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="m-0 py-1 text-sm text-muted">The bits appear once every letter has a code.</p>
                  )}
                  {decoding !== undefined && (
                    <div className="mt-4">
                      <span className="mb-1.5 block text-sm font-medium text-ink-2">Decoded so far</span>
                      <div className="flex flex-wrap gap-1.5">
                        {letters.slice(0, decoded).map((letter, i) => (
                          <Box key={i} tone={i === decoded - 1 ? 'out' : 'idle'}>
                            {show(letter)}
                          </Box>
                        ))}
                      </div>
                    </div>
                  )}
                </Panel>
              </div>

              <CounterRow>
                <Counter label="At 8 bits a letter" value={plainBits} />
                <Counter label={`Same length codes (${fixedWidth(trace.symbols.length)} bits)`} value={fixedBits} />
                <Counter label="Huffman" value={encoded ? trace.bits.length : '?'} />
                <Counter label="Saved against 8 bits" value={encoded ? `${Math.round(((plainBits - trace.bits.length) / plainBits) * 100)}%` : '?'} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the message above to see the steps.</p>
        )}
      </Card>

      <HowItWorks
        steps={[
          'Count how often each letter appears. Each letter starts as a tree of one node, weighing its count.',
          'Keep the trees in a priority queue: a list that always hands out the lightest tree first.',
          'Take out the two lightest trees and join them under a new node that weighs their sum. Put the new tree back. Repeat until one tree is left.',
          'Read the codes off the tree: every step left adds a 0, every step right adds a 1. Rare letters were joined early, so they sit deep and get long codes.',
          'Letters sit only at the leaves, so no code is the start of another. That is what "prefix-free" means, and it is why the bits need no separators.',
          'To decode, start at the root and follow the bits. Each time a leaf is reached, write its letter and go back to the root.',
          'Joining the two lightest trees first is greedy, and here greedy is provably best: no other prefix code makes the message shorter.',
        ]}
      />
    </>
  );
}
