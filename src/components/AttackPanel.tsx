// The "Break it" tab: Eve has only the ciphertext and tries to recover the
// plaintext, by brute force or by counting letters.

import { useMemo, useState } from 'react';
import {
  ENGLISH_FREQUENCY,
  bestCandidate,
  bruteForce,
  guessAdditiveKey,
  letterCounts,
  type BruteForceTarget,
  type Candidate,
} from '../attacks/attacks';
import type { AttackKind, Cipher, KeyValues } from '../ciphers/types';
import { ALPHABET, letter, lettersOnly, two } from '../ciphers/util';
import { FrequencyChart } from './FrequencyChart';
import { CheckIcon } from './Icons';
import { Button, Card, Field, Label, Panel, PresetButton, Segmented, cx } from './ui';

// Short, so the two-way switch under the heading "Attack" fits on a phone.
const ATTACK_NAMES: Record<AttackKind, string> = {
  brute: 'Brute force',
  frequency: 'Statistical',
};

/** Extra ciphertexts from the lecture, offered as one-click samples. */
const LECTURE_CIPHERTEXTS: Record<string, { label: string; text: string }[]> = {
  additive: [{ label: 'Example 3.5', text: 'UVACLYFZLJBYL' }],
};

interface Props {
  cipher: Cipher;
  /** The ciphertext currently on the "Step through" tab, if there is one. */
  currentCiphertext: string;
  /** Opens the "Step through" tab, decrypting this ciphertext with this key. */
  onStepThrough: (ciphertext: string, key: KeyValues) => void;
}

export function AttackPanel({ cipher, currentCiphertext, onStepThrough }: Props) {
  const sample = useMemo(
    () => (cipher.attackSample ? cipher.run(cipher.attackSample.text, cipher.attackSample.key, 'encrypt').output : ''),
    [cipher],
  );
  const [ciphertext, setCiphertext] = useState(sample);
  const [kind, setKind] = useState<AttackKind>(cipher.attacks[0]);
  const letters = lettersOnly(ciphertext);

  return (
    <div className="space-y-6">
      <Card title="Intercepted ciphertext">
        <Field
          label="Ciphertext to attack"
          tone="cipher"
          help={`${letters.length} ${letters.length === 1 ? 'letter' : 'letters'}. Only the letters a to z are used.`}
        >
          <textarea
            value={ciphertext}
            onChange={(event) => setCiphertext(event.target.value)}
            rows={3}
            maxLength={600}
            spellCheck={false}
            className="block w-full rounded-lg border border-line-strong bg-sunken p-3 font-mono text-sm text-ink placeholder:text-muted"
          />
        </Field>

        <div className="mt-6 flex flex-wrap gap-x-10 gap-y-5 border-t border-line pt-5">
          <div className="min-w-0">
            <Label>Try a ciphertext</Label>
            <div className="flex flex-wrap gap-2">
              <PresetButton onClick={() => setCiphertext(sample)}>Sample message</PresetButton>
              {(LECTURE_CIPHERTEXTS[cipher.id] ?? []).map((example) => (
                <PresetButton key={example.label} onClick={() => setCiphertext(example.text)}>
                  {example.label}
                </PresetButton>
              ))}
              {currentCiphertext && (
                <PresetButton onClick={() => setCiphertext(currentCiphertext)}>Use the ciphertext from Step through</PresetButton>
              )}
            </div>
          </div>

          {cipher.attacks.length > 1 && (
            <div className="min-w-0">
              <Label>Attack</Label>
              <Segmented
                label="Attack"
                options={cipher.attacks.map((attack) => ({ id: attack, label: ATTACK_NAMES[attack] }))}
                current={kind}
                onChange={setKind}
              />
            </div>
          )}
        </div>
      </Card>

      {letters.length === 0 ? (
        <Card>
          <p className="m-0 text-base text-ink-2">Enter some ciphertext to attack.</p>
        </Card>
      ) : kind === 'brute' ? (
        <BruteForce cipherId={cipher.id as BruteForceTarget} ciphertext={letters} onStepThrough={onStepThrough} />
      ) : (
        <FrequencyAttack cipher={cipher} ciphertext={letters} onStepThrough={onStepThrough} />
      )}
    </div>
  );
}

/* ---------- brute force ---------- */

const VISIBLE_ROWS = 15;

// Shared by the header cells and the body cells, so the columns line up. Each cell sets its own alignment.
const cellPad = 'px-4 py-2.5';
const headCell = cx(cellPad, 'border-b border-line-strong bg-sunken font-sans text-sm font-semibold text-ink-2');

function BruteForce({
  cipherId,
  ciphertext,
  onStepThrough,
}: {
  cipherId: BruteForceTarget;
  ciphertext: string;
  onStepThrough: Props['onStepThrough'];
}) {
  const [showAll, setShowAll] = useState(false);
  const candidates = useMemo(() => bruteForce(cipherId, ciphertext), [cipherId, ciphertext]);
  const best = bestCandidate(candidates);

  // A short key list is shown in key order, the way Eve would try them.
  // A long one is sorted so the most English-looking results come first.
  const long = candidates.length > 30;
  const ordered = long ? [...candidates].sort((a, b) => a.score - b.score) : candidates;
  const rows = long && !showAll ? ordered.slice(0, VISIBLE_ROWS) : ordered;

  return (
    <Card title={`Brute-force attack: all ${candidates.length} keys`}>
      <p className="m-0 mb-5 max-w-[72ch] text-base leading-relaxed text-ink-2">
        The key domain is so small that Eve can decrypt the message with every possible key and look for the one that
        reads as English. The fit column measures how far each result is from normal English letter frequencies (χ²,
        lower is closer), and the closest one is marked.
        {long && ' The results are sorted with the closest first.'}
      </p>

      <div className="scroll-thin overflow-x-auto rounded-xl border border-line">
        <table className="w-full border-collapse text-base">
          <thead>
            <tr>
              <th scope="col" className={cx(headCell, 'text-left')}>
                Key
              </th>
              <th scope="col" className={cx(headCell, 'text-left')}>
                Decryption
              </th>
              <th scope="col" className={cx(headCell, 'text-right whitespace-nowrap')}>
                Fit (χ²)
              </th>
              <th scope="col" className={cx(headCell, 'text-right')}>
                <span className="sr-only">Step through</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((candidate) => (
              <CandidateRow
                key={candidate.keyLabel}
                candidate={candidate}
                isBest={candidate === best}
                onStepThrough={() => onStepThrough(ciphertext, candidate.key)}
              />
            ))}
          </tbody>
        </table>
      </div>

      {long && (
        <div className="mt-4">
          <Button onClick={() => setShowAll(!showAll)}>
            {showAll ? `Show the closest ${VISIBLE_ROWS}` : `Show all ${candidates.length} keys`}
          </Button>
        </div>
      )}

      {ciphertext.length < 12 && (
        <p className="m-0 mt-4 max-w-[72ch] text-base leading-relaxed text-ink-2">
          This message is very short, so the marked result may be wrong. Read down the list for the one that makes
          sense.
        </p>
      )}
    </Card>
  );
}

function CandidateRow({
  candidate,
  isBest,
  onStepThrough,
}: {
  candidate: Candidate;
  isBest: boolean;
  onStepThrough: () => void;
}) {
  return (
    // The closest fit is tinted green, the colour for a correct result.
    <tr className={cx('border-b border-line last:border-b-0', isBest && 'bg-key-soft')}>
      <td className={cx(cellPad, 'font-mono whitespace-nowrap text-ink tabular-nums')}>{candidate.keyLabel}</td>
      {/* max-w-0 with w-full lets this column take the spare width and cut long text short instead of widening the table. */}
      <td className={cx(cellPad, 'w-full max-w-0')}>
        <div className="flex items-center gap-3">
          <span title={candidate.plaintext} className={cx('truncate font-mono', isBest ? 'font-semibold text-ink' : 'text-ink-2')}>
            {candidate.plaintext}
          </span>
          {isBest && (
            <span className="inline-flex shrink-0 items-center gap-1 rounded-md bg-done px-2 py-0.5 text-sm font-semibold text-on-signal">
              <CheckIcon />
              Best match
            </span>
          )}
        </div>
      </td>
      <td className={cx(cellPad, 'text-right font-mono whitespace-nowrap text-ink-2 tabular-nums')}>
        {Number.isFinite(candidate.score) ? Math.round(candidate.score).toLocaleString() : '-'}
      </td>
      <td className={cx(cellPad, 'text-right whitespace-nowrap')}>
        {isBest && (
          <button
            type="button"
            onClick={onStepThrough}
            className="text-sm font-semibold text-accent-ink underline underline-offset-2 hover:text-ink"
          >
            Step through
          </button>
        )}
      </td>
    </tr>
  );
}

/* ---------- statistical attack ---------- */

function FrequencyAttack({
  cipher,
  ciphertext,
  onStepThrough,
}: {
  cipher: Cipher;
  ciphertext: string;
  onStepThrough: Props['onStepThrough'];
}) {
  const counts = letterCounts(ciphertext);
  const total = ciphertext.length;
  const shares = counts.map((count) => (count / total) * 100);
  const yMax = Math.max(15, Math.ceil(Math.max(...shares, ...ENGLISH_FREQUENCY) / 5) * 5);
  const topLetter = counts.indexOf(Math.max(...counts));

  // Ciphertext letters from most to least common, leaving out letters that never appear.
  const ranked = counts
    .map((count, i) => ({ count, i }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => b.count - a.count);

  return (
    <Card title="Statistical attack: count the letters">
      <p className="m-0 mb-6 max-w-[72ch] text-base leading-relaxed text-ink-2">
        A monoalphabetic cipher always replaces a letter with the same ciphertext letter, so the letter frequencies of
        the language survive encryption. In English, e is the most common letter by a wide margin. Compare the shape of
        the two charts.
      </p>

      {/* One above the other, on the same scale, so each letter's bars line up for comparison. */}
      <div className="flex flex-col gap-8">
        <FrequencyChart
          title="Typical English"
          subtitle="Share of each letter in ordinary English text"
          labels={ALPHABET.split('')}
          values={ENGLISH_FREQUENCY}
          tone="plain"
          yMax={yMax}
          highlight={4}
        />
        <FrequencyChart
          title="This ciphertext"
          subtitle={`Share of each letter in the ${total} letters intercepted`}
          labels={ALPHABET.toUpperCase().split('')}
          values={shares}
          counts={counts}
          tone="cipher"
          yMax={yMax}
          highlight={topLetter}
        />
      </div>

      <div className="mt-6">
        <Panel title="What the counts give away">
          <div className="max-w-[72ch] space-y-2 text-base leading-relaxed text-ink">
            {cipher.id === 'additive' ? (
              <AdditiveConclusion ciphertext={ciphertext} onStepThrough={onStepThrough} />
            ) : (
              <>
                <p className="m-0">
                  Most common ciphertext letters:{' '}
                  <span className="font-mono font-semibold">
                    {ranked
                      .slice(0, 8)
                      .map((entry) => letter(entry.i).toUpperCase())
                      .join(' ')}
                  </span>
                  . Most common English letters: <span className="font-mono font-semibold">e t a o i n s h</span>.
                </p>
                <p className="m-0 text-ink-2">
                  Start by guessing that {letter(topLetter).toUpperCase()} stands for e, then use common short words (the,
                  and, to, of) to work out the rest of the table. The order rarely matches exactly, which is why this
                  attack takes some trial and error, but it is far faster than trying 26! keys.
                </p>
              </>
            )}
          </div>
        </Panel>
      </div>

      {total < 40 && (
        <p className="m-0 mt-4 max-w-[72ch] text-base leading-relaxed text-ink-2">
          This message has only {total} letters. Frequencies are unreliable in short messages, so the most common letter
          may not be e.
        </p>
      )}
    </Card>
  );
}

function AdditiveConclusion({
  ciphertext,
  onStepThrough,
}: {
  ciphertext: string;
  onStepThrough: Props['onStepThrough'];
}) {
  const guess = guessAdditiveKey(ciphertext);
  if (!guess) return null;
  const top = letter(guess.topLetter).toUpperCase();
  const agrees = guess.keyFromE === guess.bestFitKey;
  const key = agrees ? guess.keyFromE : guess.bestFitKey;

  return (
    <>
      <p className="m-0">
        The most common ciphertext letter is <span className="font-mono font-semibold">{top}</span> ({guess.topCount}{' '}
        {guess.topCount === 1 ? 'time' : 'times'}). If {top} stands for e, the key is{' '}
        <span className="font-mono">
          ({two(guess.topLetter)} − 04) mod 26 = <span className="font-semibold">{guess.keyFromE}</span>
        </span>
        .
      </p>
      {agrees ? (
        <p className="m-0 text-ink-2">Comparing all 26 letters with English gives the same key.</p>
      ) : (
        <p className="m-0 text-ink-2">
          Comparing all 26 letters with English suggests key {guess.bestFitKey} instead. In this message the most
          common letter is probably not e, which happens with short texts.
        </p>
      )}
      <div className="pt-2">
        <Button primary onClick={() => onStepThrough(ciphertext, { k: String(key) })}>
          Decrypt with key {key}
        </Button>
      </div>
    </>
  );
}
