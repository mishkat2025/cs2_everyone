// The chained hash table page: the sum that picks a bucket, the load factor,
// and the buckets with their chains. The steps come from chaining.ts.

import { Counter, CounterRow } from '../../components/ui';
import { Stage } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { CHAIN_DEFAULTS, divisionText, emptyChain, runChaining, type ChainState } from './chaining';
import { chainingPseudocode, chainingSources } from './chainingCode';
import { Buckets, HashSum, KeyBox, LoadMeter } from './parts';

export const CHAINING_SUMMARY =
  'An array of buckets, each a short linked list. The key picks its bucket, so a search walks one short chain instead of the whole table.';

function ChainView({ state }: { state: ChainState }) {
  const size = state.buckets.length;
  const keys = state.buckets.flat().filter((node) => node.state !== 'removed');
  const label = `A table of ${size} buckets holding ${keys.length} keys. ${state.buckets
    .map((chain, b) => (chain.length ? `Bucket ${b}: ${chain.map((node) => node.key).join(', ')}` : ''))
    .filter(Boolean)
    .join('. ')}`;

  return (
    <Stage caption="Each bucket is a cell of the array. A dot and an arrow are a link to a node; a slash means the link points nowhere.">
      <div className="flex flex-col gap-5">
        <div className="@container">
          <div className="grid gap-3 @xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]">
            <HashSum
              idle="key mod m, the remainder after dividing by the number of buckets."
              sum={state.hash && `${state.hash.key} mod ${state.hash.size} = ${state.hash.bucket}`}
              detail={state.hash && divisionText(state.hash.key, state.hash.size)}
            />
            <LoadMeter
              count={state.count}
              size={size}
              limit={CHAIN_DEFAULTS.maxLoad}
              limitLabel={`The table grows once this passes ${CHAIN_DEFAULTS.maxLoad} (the line).`}
            />
            <div className="rounded-lg border border-line bg-surface px-4 py-3">
              <CounterRow>
                <Counter label="Comparisons" value={state.comparisons} />
              </CounterRow>
            </div>
          </div>
        </div>

        {state.moving && (
          <div className="rounded-lg border border-line bg-surface px-4 py-3">
            <span className="mb-2 block text-sm text-muted">
              Still to place, from the old table of {state.moving.from} buckets
            </span>
            {state.moving.keys.length === 0 ? (
              <span className="text-sm text-muted">None left.</span>
            ) : (
              <div className="flex flex-wrap gap-1.5">
                {state.moving.keys.map((node) => (
                  <KeyBox key={node.id} state={node.state}>
                    {node.key}
                  </KeyBox>
                ))}
              </div>
            )}
          </div>
        )}

        <Buckets
          buckets={state.buckets.map((chain) => chain.map((node) => ({ id: node.id, text: String(node.key), state: node.state })))}
          active={state.bucket}
          label={label}
        />
      </div>
    </Stage>
  );
}

export const chaining = defineStructure<ChainState>({
  id: 'hash-table-chaining',
  name: 'Hash table: chaining',
  aka: 'separate chaining, hash map',
  summary: CHAINING_SUMMARY,
  stats: [
    { label: 'Search, average', value: 'O(1 + n/m)' },
    { label: 'Search, worst', value: 'O(n)' },
    { label: 'Grows when', value: 'n/m > 1' },
    { label: 'New size', value: '2m + 1' },
  ],
  howItWorks: [
    'A hash table keeps its keys in an array of m buckets. A hash function turns each key into a bucket number. Here it is key mod m: the remainder after dividing the key by m.',
    'Two keys can get the same bucket. This is called a collision. With chaining, each bucket holds a linked list (a chain) of all the keys that landed there.',
    'To insert, search for or delete a key, work out its bucket and walk only that chain. No other bucket is looked at.',
    'The load factor is keys ÷ buckets, the average length of a chain. While it stays small, every operation takes a few steps however many keys there are.',
    'When the load factor passes 1, the table grows to 2m + 1 buckets. A key\'s bucket depends on m, so every key is hashed again and moved. This is called rehashing.',
    'Growing is slow, but it happens rarely, because the table roughly doubles each time. Spread over all the inserts, each insert still costs O(1) on average.',
  ],
  pseudocode: chainingPseudocode,
  sources: chainingSources,
  operations: [
    { name: 'insert', takesValue: true, min: 0 },
    { name: 'search', takesValue: true, min: 0 },
    { name: 'delete', takesValue: true, min: 0 },
  ],
  defaultOps: 'insert 12, insert 7, insert 22, insert 15, insert 3, search 12, search 8, insert 9, delete 7, search 12',
  presets: [
    { label: 'Collisions, then a resize', ops: 'insert 12, insert 7, insert 22, insert 15, insert 3, search 12, search 8, insert 9, delete 7, search 12' },
    { label: 'Everything in one bucket', ops: 'insert 5, insert 10, insert 15, insert 20, search 5, search 25' },
    { label: 'Delete from a chain', ops: 'insert 4, insert 9, insert 14, delete 9, delete 14, search 4, delete 50' },
    { label: 'Growing twice', ops: 'insert 31, insert 4, insert 17, insert 26, insert 8, insert 42, insert 13, insert 55, insert 70, insert 2, insert 64, insert 39' },
    { label: 'Repeats are ignored', ops: 'insert 6, insert 11, insert 6, search 11, insert 11' },
  ],
  empty: emptyChain(),
  run: (ops) => runChaining(ops),
  View: ChainView,
});
