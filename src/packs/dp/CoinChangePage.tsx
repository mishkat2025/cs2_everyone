// The coin change page: a set of coins and an amount, the one-row table of
// fewest coins filled from left to right with an arc for every coin tried,
// the coins read back at the end, and the greedy shortcut beside it.

import { useMemo, useState } from 'react';
import { PlayerControls } from '../../components/PlayerControls';
import { StepLog } from '../../components/StepLog';
import { Card, Counter, CounterRow, ErrorNote, Field, HowItWorks, Legend, PageHeader, Panel, SimLayout, StepNote, TextField, cx, inputClass } from '../../components/ui';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { MAX_AMOUNT, MAX_COIN, MAX_COINS, coinPseudocode, coinsWord, greedyCoins, runCoinChange, type CoinStep, type TryResult } from './coinChange';
import { coinSources } from './coinChangeCode';
import { DpTable } from './DpTable';
import { parseNumbers, parseWhole } from './parse';
import { Board, Box, PresetRow, TableLegend, type BoxTone } from './parts';
import { show } from './table';
import { coinTrace } from './trace';

export const COIN_SUMMARY =
  'Find the fewest coins that add up to an amount. Always grabbing the biggest coin can fail; a table of every smaller amount never does.';

const PRESETS = [
  { label: 'Greedy is wrong: 1, 5, 6, 9 for 11', coins: '1, 5, 6, 9', amount: '11' },
  { label: 'Greedy is wrong: 1, 3, 4 for 6', coins: '1, 3, 4', amount: '6' },
  { label: 'Greedy gets stuck: 3, 4 for 6', coins: '3, 4', amount: '6' },
  { label: 'Pence: 1, 2, 5, 10 for 13', coins: '1, 2, 5, 10', amount: '13' },
  { label: 'Cannot be made: 4, 6 for 9', coins: '4, 6', amount: '9' },
];

const NO_STEPS: CoinStep[] = [];

const tryWords = (result: TryResult) => (result === null ? 'not yet' : result === 'big' ? 'too big' : result === 'none' ? 'no way' : coinsWord(result));

/** A row of coins: square boxes, each with its value. */
function CoinRow({ coins, empty }: { coins: number[]; empty: string }) {
  if (coins.length === 0) return <p className="m-0 py-1 text-sm text-muted">{empty}</p>;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {coins.map((coin, k) => (
        <Box key={k} tone="done">
          {coin}
        </Box>
      ))}
    </div>
  );
}

export function CoinChangePage() {
  const [coinsText, setCoinsText] = useState(PRESETS[0].coins);
  const [amountText, setAmountText] = useState(PRESETS[0].amount);

  const coins = useMemo(() => parseNumbers(coinsText, 'coins', { min: 1, max: MAX_COIN, most: MAX_COINS }), [coinsText]);
  const amount = useMemo(() => parseWhole(amountText, 'the amount', 1, MAX_AMOUNT), [amountText]);
  const error = coins.error ?? amount.error;
  const trace = useMemo(() => (coins.value && amount.value !== undefined ? runCoinChange(coins.value, amount.value) : undefined), [coins.value, amount.value]);
  const steps = trace?.steps ?? NO_STEPS;
  const player = usePlayer(steps.length, steps);
  // The text version of the same steps the player plays.
  const log = useMemo(() => (trace ? coinTrace(trace) : undefined), [trace]);
  usePlayerKeys(player);

  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const walking = current !== undefined && current.line >= 6;
  const greedy = trace ? greedyCoins(trace.coins, trace.amount) : { coins: [], complete: false };
  // The table's answer in the comparison stays hidden until the run reaches it.
  const finished = steps.length > 0 && player.step === steps.length;

  // The small number in a cell is the last coin used to make that amount, once it is known.
  const notes = trace
    ? trace.best.map((_, a) => {
        if (!current || a === 0) return undefined;
        if (a <= current.settled) return trace.last[a] ? `+${trace.last[a]}` : undefined;
        if (a === current.amount && current.bestCoin) return `+${current.bestCoin}`;
        return undefined;
      })
    : [];
  const tried = current && trace ? steps.slice(0, player.step).filter((step) => step.coin !== undefined).length : 0;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Dynamic programming']}
        title="Coin change"
        aka="change-making problem"
        summary={COIN_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(A × k)' },
          { label: 'Best, average, worst', value: 'all O(A × k)' },
          { label: 'A, k', value: 'amount, number of coin values' },
          { label: 'Table', value: 'A + 1 cells' },
          { label: 'Coins', value: 'as many of each as needed' },
          { label: 'Greedy', value: 'can be wrong' },
        ]}
      />

      <Card title="Coins and amount">
        <div className="flex flex-wrap items-start gap-x-6 gap-y-4">
          <TextField
            label="Coins"
            value={coinsText}
            onChange={setCoinsText}
            tone="plain"
            className="flex-1 basis-56"
            help={`Up to ${MAX_COINS} coin values from 1 to ${MAX_COIN}. There are as many of each as you need.`}
          />
          <Field label="Amount to make" help={`1 to ${MAX_AMOUNT}.`} className="max-w-56">
            <input type="number" value={amountText} onChange={(event) => setAmountText(event.target.value)} className={cx(inputClass, 'w-28')} />
          </Field>
          <PresetRow
            presets={PRESETS}
            onPick={(preset) => {
              setCoinsText(preset.coins);
              setAmountText(preset.amount);
            }}
          />
        </div>
        {error && <ErrorNote>{error}</ErrorNote>}
      </Card>

      <Card
        title="Step by step"
        action={
          <Legend>
            <TableLegend readLabel="Smaller amount it builds on" pathLabel="Coins read back" />
          </Legend>
        }
      >
        {trace ? (
          <div role="region" aria-label="Coin change, step by step" className="flex flex-col gap-5">
            <PlayerControls player={player} />
            <SimLayout code={<CodePanel sources={coinSources} pseudocode={coinPseudocode} line={current ? current.line : -1} />}>
              <Board caption="Each cell is the fewest coins that make its amount, and ∞ means it cannot be made yet. The small +c is the last coin used. An arc joins an amount to the smaller amount left after one coin.">
                <DpTable
                  label={`The table of fewest coins for amounts 0 to ${trace.amount}. ${current ? current.note : 'Nothing filled yet.'}`}
                  headWidth={1.5}
                  rowHeads={[{ text: 'best' }]}
                  colHeads={trace.best.map((_, a) => ({ text: String(a) }))}
                  values={[(current?.table[0] ?? trace.best.map(() => null)).map((v) => (v === null ? null : show(v)))]}
                  current={current?.current}
                  reads={current?.reads}
                  path={current?.path}
                  links={current?.links}
                  notes={[notes]}
                  arcRoom={100}
                />
              </Board>

              <StepNote>{current ? current.note : `Press play to work out the fewest coins for every amount from 0 up to ${trace.amount}.`}</StepNote>
              {log && <StepLog trace={log} player={player} />}

              <CounterRow>
                <Counter label="Amounts finished" value={`${current?.settled ?? 0} of ${trace.amount}`} />
                <Counter label="Coins tried" value={tried} />
                <Counter label={`Fewest coins for ${trace.amount}`} value={walking ? (trace.answer ? trace.answer.length : '∞') : '?'} />
              </CounterRow>

              {walking ? (
                <Panel title="Coins read back" hint={current.picked.length ? `${current.picked.join(' + ')} = ${current.picked.reduce((sum, c) => sum + c, 0)}` : undefined}>
                  <CoinRow coins={current.picked} empty={trace.answer ? 'None yet: the walk starts at the last cell.' : `No mix of these coins makes ${trace.amount}.`} />
                </Panel>
              ) : (
                <Panel title={current?.amount ? `Coins tried for amount ${current.amount}` : 'Coins tried'} hint="yellow: being tried, green: best so far">
                  <div className="flex flex-wrap gap-2">
                    {trace.coins.map((coin, k) => {
                      const result = current?.tries[k] ?? null;
                      const tone: BoxTone =
                        coin === current?.coin ? 'current' : coin === current?.bestCoin ? 'done' : result === null || result === 'big' ? 'empty' : 'idle';
                      return (
                        <Box key={coin} tone={tone} sub={current?.amount ? `${tryWords(result)}${tone === 'done' ? ', best' : ''}` : ' '} wide>
                          {coin}
                        </Box>
                      );
                    })}
                  </div>
                </Panel>
              )}
            </SimLayout>
          </div>
        ) : (
          <p className="m-0 text-base text-ink-2">Fix the coins or the amount above to see the steps.</p>
        )}
      </Card>

      {trace && (
        <Card title="The greedy shortcut, for comparison" subtitle="Always take the biggest coin that still fits.">
          <div className="grid gap-4 lg:grid-cols-2">
            <Panel title="Greedy" hint={greedy.complete ? coinsWord(greedy.coins.length) : 'stuck'}>
              <CoinRow coins={greedy.coins} empty="No coin fits at all." />
            </Panel>
            <Panel title="The table" hint={finished ? (trace.answer ? coinsWord(trace.answer.length) : 'cannot be made') : undefined}>
              {finished ? (
                <CoinRow coins={trace.answer ?? []} empty={`No mix of these coins makes ${trace.amount}.`} />
              ) : (
                <p className="m-0 py-1 text-sm text-muted">Play the steps above to the end to see what the table finds.</p>
              )}
            </Panel>
          </div>
          <p className="m-0 mt-4 max-w-[72ch] text-base text-ink-2">
            {!finished
              ? greedy.complete
                ? `Greedy makes ${trace.amount} with ${coinsWord(greedy.coins.length)}. Is that the fewest? The table will tell.`
                : `Greedy gets stuck with ${trace.amount - greedy.coins.reduce((sum, c) => sum + c, 0)} left that no coin fits. Can the table do better?`
              : !trace.answer
              ? `Neither can make ${trace.amount}: every mix of ${trace.coins.join(', ')} misses it.`
              : !greedy.complete
                ? `Greedy gets stuck with ${trace.amount - greedy.coins.reduce((sum, c) => sum + c, 0)} left that no coin fits, although the amount can be made with ${coinsWord(trace.answer.length)}.`
                : greedy.coins.length > trace.answer.length
                  ? `Greedy uses ${coinsWord(greedy.coins.length)} where ${trace.answer.length} will do: the biggest coin first is not always best.`
                  : `Here greedy also finds the fewest, ${coinsWord(greedy.coins.length)}. Coins like pence are designed so that it always does; try "Greedy is wrong" to see a set where it does not.`}
          </p>
        </Card>
      )}

      <HowItWorks
        steps={[
          'Grabbing the biggest coin that fits is quick, but with some coins it uses more than needed: with 1, 3 and 4, it makes 6 as 4 + 1 + 1 instead of 3 + 3.',
          'The table works out the fewest coins for every amount from 0 up to the one you want. Amount 0 needs none; every other amount starts at ∞, meaning not made yet.',
          'For an amount a, any coin c that fits could be the last coin. Then the rest, a − c, is a smaller amount whose best is already in the table, so that choice costs best[a − c] + 1.',
          'The cell keeps the smallest of these, and notes which coin gave it.',
          'Once the last cell is filled, the coins are read back: take the noted coin, step left by its value, and repeat until reaching 0.',
          'Each amount tries each coin once, so the work grows with the amount times the number of coins.',
        ]}
      />
    </>
  );
}
