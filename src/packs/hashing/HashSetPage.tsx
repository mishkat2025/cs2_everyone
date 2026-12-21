// The hash set page: a list goes in, each value is looked up in the set's
// buckets, repeats are skipped and first copies come out in order. A last card
// lets the visitor add, look up and remove values by hand. The steps come from
// hashSet.ts.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import {
  Button,
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  Legend,
  PageHeader,
  PresetButton,
  SimLayout,
  StepNote,
  Swatch,
  TextField,
} from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Stage, Tag } from '../../structures/parts';
import type { CellState } from '../../structures/types';
import { MAX_ITEMS, SET_BUCKETS, applySetAction, bucketsOf, hashParts, parseItems, runDedupe, type DedupeStep, type SetAction } from './hashSet';
import { hashSetPseudocode, hashSetSources } from './hashSetCode';
import { hashSetTrace } from './trace';
import { Buckets, HashSum, KeyBox } from './parts';

export const HASH_SET_SUMMARY =
  'A collection that holds each value once and can say in one step whether a value is in it. The everyday use: removing repeats from a list.';

const PRESETS = [
  { label: 'Words with repeats', list: 'cat, dog, cat, emu, dog, owl, act, cat' },
  { label: 'Numbers', list: '4, 8, 15, 16, 23, 42, 8, 15, 4' },
  { label: 'Anagrams share a bucket', list: 'cat, act, tac, god, dog, cat' },
  { label: 'No repeats', list: 'owl, bee, ant, elk, yak' },
  { label: 'All the same', list: 'dog, dog, dog, dog' },
];

const NO_STEPS: DedupeStep[] = [];

/** A row of values in boxes, with a word under each saying what happened to it. */
function ValueRow({ values, states, words, tagAt, empty }: { values: string[]; states: CellState[]; words?: string[]; tagAt?: number; empty: string }) {
  if (values.length === 0) return <p className="m-0 flex h-11 items-center text-sm text-muted">{empty}</p>;
  return (
    <div className="scroll-thin overflow-x-auto pb-1">
      <ol className="m-0 flex w-max list-none gap-1.5 p-0">
        {values.map((value, i) => (
          <li key={i} className="flex min-w-11 flex-col items-center gap-1">
            <KeyBox state={states[i]}>{value}</KeyBox>
            <span className="flex h-5 items-center text-sm text-muted">{i === tagAt ? <Tag>x</Tag> : (words?.[i] ?? '')}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}

function DedupePicture({ items, step }: { items: string[]; step: DedupeStep | undefined }) {
  const marks = step?.marks ?? items.map(() => 'waiting' as const);
  const states: CellState[] = items.map((_, i) => (i === step?.at ? 'active' : marks[i] === 'kept' ? 'new' : marks[i] === 'repeat' ? 'removed' : 'idle'));
  const words = marks.map((mark) => (mark === 'kept' ? 'kept' : mark === 'repeat' ? 'repeat' : ''));
  const buckets = step?.buckets ?? Array.from({ length: SET_BUCKETS }, () => []);
  const hash = step?.hash;
  const output = step?.output ?? [];

  return (
    <Stage caption={`The set is a table of ${SET_BUCKETS} buckets, each a chain of values. A number is its own hash; a word's hash is the sum of its letters (a = 1 ... z = 26).`}>
      <div className="flex flex-col gap-5">
        <div>
          <span className="mb-1.5 block text-sm font-medium text-ink-2">The list, read left to right</span>
          <ValueRow values={items} states={states} words={words} tagAt={step && step.at >= 0 ? step.at : undefined} empty="" />
        </div>

        <div className="@container">
          <div className="grid gap-4 @2xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)] @2xl:items-start">
            <HashSum
              idle="Each value's hash picks the one bucket it can be in."
              sum={hash && `bucket ${hash.bucket}`}
              detail={hash && (/^\d/.test(hash.item) ? `${hash.item} mod ${SET_BUCKETS} = ${hash.bucket}` : `${hash.sum}; ${hash.total} mod ${SET_BUCKETS} = ${hash.bucket}`)}
            />
            <Buckets
              buckets={buckets.map((chain) => chain.map((node) => ({ id: node.id, text: node.text, state: node.state })))}
              active={step?.bucket}
              label={`The set: ${buckets.map((chain, b) => (chain.length ? `bucket ${b} holds ${chain.map((node) => node.text).join(', ')}` : '')).filter(Boolean).join('; ') || 'empty'}.`}
            />
          </div>
        </div>

        <div>
          <span className="mb-1.5 block text-sm font-medium text-ink-2">Out: first copies only, in order</span>
          <ValueRow values={output} states={output.map((_, i) => (step?.line === 4 && i === output.length - 1 ? 'new' : 'idle'))} empty="Nothing yet." />
        </div>
      </div>
    </Stage>
  );
}

/**
 * A number that stays the same for a value however the set changes, so its node
 * animates instead of being redrawn: a number is itself, a word is read as a
 * base-27 number (it has at most 10 letters, so this stays exact).
 */
const valueId = (value: string) => (/^\d+$/.test(value) ? Number(value) : 1000 + [...value].reduce((id, letter) => id * 27 + letter.charCodeAt(0) - 96, 0));

/** The card where the visitor adds, looks up and removes values by hand, starting from the set the list built. */
function TrySet({ start }: { start: string[] }) {
  const [values, setValues] = useState(start);
  const [text, setText] = useState('emu');
  const [last, setLast] = useState<{ bucket: number; item: string; note: string; found: boolean } | undefined>(undefined);

  const parsed = parseItems(text);
  const error = parsed.error ?? (parsed.items && parsed.items.length > 1 ? 'Type one value at a time.' : undefined);
  const item = !error && parsed.items ? parsed.items[0] : undefined;

  const act = (action: SetAction) => {
    if (!item) return;
    if (action === 'add' && !values.includes(item) && values.length >= MAX_ITEMS) {
      setLast({ bucket: hashParts(item).bucket, item, found: false, note: `This page keeps the set to ${MAX_ITEMS} values so the picture fits. Remove one first.` });
      return;
    }
    const outcome = applySetAction(values, action, item);
    setValues(outcome.values);
    setLast({ bucket: outcome.bucket, item, note: outcome.note, found: outcome.found });
  };

  const buckets = bucketsOf(values).map((chain) =>
    chain.map((value) => ({ id: valueId(value), text: value, state: (last && value === last.item ? 'found' : 'idle') as CellState })),
  );

  return (
    <Card
      title="Add, contains and remove"
      subtitle="Try the three set operations on the set the list built."
      action={
        <Legend>
          <Swatch className="bg-compare">Bucket looked in</Swatch>
          <Swatch className="bg-done">Added or found</Swatch>
        </Legend>
      }
    >
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-x-4 gap-y-3">
          <TextField label="Value" value={text} onChange={setText} tone="plain" className="w-48" maxLength={12} help="A word or a number." />
          <div className="flex flex-wrap gap-2 pb-7">
            <Button onClick={() => act('add')} disabled={!item}>
              Add
            </Button>
            <Button onClick={() => act('contains')} disabled={!item}>
              Check contains
            </Button>
            <Button onClick={() => act('remove')} disabled={!item}>
              Remove
            </Button>
          </div>
        </div>
        {error && text.trim() !== '' && <ErrorNote>{error}</ErrorNote>}
        <Stage>
          <Buckets
            buckets={buckets}
            active={last?.bucket}
            label={`The set holds ${values.length} value${values.length === 1 ? '' : 's'}: ${values.join(', ') || 'none'}.`}
          />
        </Stage>
        <StepNote>{last ? last.note : `The set holds ${values.length} value${values.length === 1 ? '' : 's'}. Type a value and press a button: each operation looks in one bucket only.`}</StepNote>
      </div>
    </Card>
  );
}

export function HashSetPage() {
  const [text, setText] = useState(PRESETS[0].list);
  const parsed = useMemo(() => parseItems(text), [text]);
  const trace = useMemo(() => (parsed.items ? runDedupe(parsed.items) : undefined), [parsed.items]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  // The same steps in the shared trace shape, for the text version of the steps.
  const log = useMemo(() => (trace && trace.steps.length > 0 ? hashSetTrace(trace) : undefined), [trace]);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const read = current ? current.marks.filter((mark) => mark !== 'waiting').length : 0;
  const repeats = current ? current.marks.filter((mark) => mark === 'repeat').length : 0;

  return (
    <>
      <PageHeader
        tags={['Data structures', 'Hashing and sets']}
        title="Hash set"
        aka="HashSet, set, unordered_set"
        summary={HASH_SET_SUMMARY}
        stats={[
          { label: 'Add, contains, remove', value: 'O(1) average' },
          { label: 'Removing repeats', value: 'O(n)' },
          { label: 'Without a set', value: 'O(n²)' },
          { label: 'Keeps insertion order', value: 'no' },
        ]}
      />

      <Card title="A list with repeats">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-4">
          <TextField
            label="Values, separated by commas"
            value={text}
            onChange={setText}
            tone="plain"
            className="flex-1 basis-80"
            help={`Up to ${MAX_ITEMS} words or numbers from 0 to 999.`}
          />
          <div>
            <span className="mb-2 block text-sm font-medium text-ink">Try an example</span>
            <div className="flex flex-wrap gap-2">
              {PRESETS.map((preset) => (
                <PresetButton key={preset.label} onClick={() => setText(preset.list)}>
                  {preset.label}
                </PresetButton>
              ))}
            </div>
          </div>
        </div>
        {parsed.error && <ErrorNote>{parsed.error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <Swatch className="bg-compare">Looking at</Swatch>
            <Swatch className="bg-done">Kept, or found in the set</Swatch>
            <Swatch className="bg-swap">A repeat, skipped</Swatch>
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Hash set, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={hashSetSources} pseudocode={hashSetPseudocode} line={current ? current.line : -1} />}>
              <DedupePicture items={trace.items} step={current} />
              <StepNote>{current ? current.note : `Press play to read the ${trace.items.length} values one at a time. Each is looked up in the set: a value already there is a repeat.`}</StepNote>
              {log && <StepLog trace={log} player={player} />}
              <CounterRow>
                <Counter label="Values read" value={`${read} of ${trace.items.length}`} />
                <Counter label="Repeats skipped" value={repeats} />
                <Counter label="Comparisons" value={current?.comparisons ?? 0} />
              </CounterRow>
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the list above to see the steps.</p>
        )}
      </Card>

      {trace && <TrySet key={trace.output.join(',')} start={trace.output} />}

      <HowItWorks
        steps={[
          'A set holds each value at most once. A hash set keeps its values in a hash table: the hash of a value picks the one bucket it can be in.',
          'contains(x) works out x\'s bucket and looks only along that bucket\'s short chain. add(x) does the same, and puts x there if it is missing. remove(x) unlinks it.',
          'To remove repeats from a list, read it from left to right. If a value is already in the set, it is a repeat: skip it. If not, add it to the set and to the output.',
          'Without a set, each value would be compared with every value before it: about n² ÷ 2 comparisons. With a set it is about one bucket check per value.',
          'Different values can share a bucket. Here cat and act have the same letter sum, so a lookup compares the values themselves before saying yes.',
          'Python\'s set, Java\'s HashSet and C++\'s unordered_set work this way, with a stronger hash and a table that grows as it fills.',
        ]}
      />
    </>
  );
}
