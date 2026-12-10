// Page pieces the string topics share: the row of example buttons, the text
// and pattern boxes, the colour key, a small table of letters and numbers,
// and the step-to-picture helper the four searches use.

import type { ReactNode } from 'react';
import { PresetButton, Swatch, TextField, cx } from '../../components/ui';
import { boxClass, type BandRow, type StripProps } from './Strip';
import { MAX_PATTERN, MAX_TEXT, plural, type SearchStep, type Tone } from './search';

/** The "Try an example" buttons of an input card. */
export function PresetRow<T extends { label: string }>({ presets, onPick, title = 'Try an example' }: { presets: T[]; onPick: (preset: T) => void; title?: string }) {
  return (
    <div className="min-w-0 basis-full">
      <span className="mb-1.5 block text-sm font-medium text-ink">{title}</span>
      <div className="flex flex-wrap gap-2">
        {presets.map((preset) => (
          <PresetButton key={preset.label} onClick={() => onPick(preset)}>
            {preset.label}
          </PresetButton>
        ))}
      </div>
    </div>
  );
}

/** The text and pattern boxes every search page opens with. Extra fields go in `children`. */
export function SearchFields({
  text,
  pattern,
  onText,
  onPattern,
  maxText = MAX_TEXT,
  maxPattern = MAX_PATTERN,
  children,
}: {
  text: string;
  pattern: string;
  onText: (value: string) => void;
  onPattern: (value: string) => void;
  maxText?: number;
  maxPattern?: number;
  children?: ReactNode;
}) {
  return (
    <>
      <TextField
        label="Text"
        value={text}
        onChange={onText}
        tone="plain"
        className="flex-[2_1_18rem]"
        maxLength={maxText + 10}
        help={`Letters a to z or digits 0 to 9, up to ${maxText}.`}
      />
      <TextField
        label="Pattern to find"
        value={pattern}
        onChange={onPattern}
        tone="plain"
        className="flex-[1_1_12rem]"
        maxLength={maxPattern + 10}
        help={`Up to ${maxPattern}, and no longer than the text.`}
      />
      {children}
    </>
  );
}

/** The colours every search picture uses. Pages add their own after these; `look` = false leaves out yellow for pages that never use it. */
export function SearchLegend({ children, look = true }: { children?: ReactNode; look?: boolean }) {
  return (
    <>
      {look && <Swatch className="bg-compare">Looking at</Swatch>}
      <Swatch className="bg-done">Same letter, or a match</Swatch>
      <Swatch className="border border-done bg-key-soft">Known to match</Swatch>
      <Swatch className="bg-swap">Different letter</Swatch>
      {children}
    </>
  );
}

/** A band under the text for every match found so far. */
export function matchBands(found: number[], length: number): BandRow {
  return { label: 'Matches', bands: found.map((start) => ({ from: start, length, tone: 'found' as const, text: `at ${start}` })) };
}

/**
 * How many columns a run of a search needs at most: the text, or further when
 * the pattern ends up hanging off the end (KMP and Horspool can do that).
 */
export function columnsFor(steps: { shift: number }[], text: string, pattern: string): number {
  let columns = text.length;
  for (const step of steps) columns = Math.max(columns, step.shift + pattern.length);
  return columns;
}

/** Turns one step of a search into the picture's settings. */
export function searchStrip(step: SearchStep | undefined, text: string, pattern: string, extra: Partial<StripProps> = {}): StripProps {
  const shift = step?.shift ?? 0;
  return {
    label:
      `The text ${text} with the pattern ${pattern} under position ${shift}. ` +
      (step && step.found.length > 0 ? `Matches so far start at ${step.found.join(', ')}.` : 'No matches yet.'),
    text,
    textTones: step?.text,
    tags: step?.tags ?? {},
    bandRows: [matchBands(step?.found ?? [], pattern.length)],
    pattern: { letters: pattern, shift, tones: step?.pattern, tags: step?.patternTags },
    jump: step?.from === undefined ? undefined : { from: step.from, to: shift },
    ...extra,
  };
}

/** "1 match at 4", "2 matches at 4 and 9", "no matches" */
export function describeMatches(found: number[]): string {
  if (found.length === 0) return 'no matches';
  const list = found.length === 1 ? `${found[0]}` : `${found.slice(0, -1).join(', ')} and ${found[found.length - 1]}`;
  return `${plural(found.length, 'match', 'matches')} at ${list}`;
}

/** A small table of keys with a value under each, for example letters and how far each one shifts. */
export function KeyTable({ entries, label }: { entries: { key: string; value: string; tone?: Tone }[]; label: string }) {
  return (
    <div role="img" aria-label={label} className="scroll-thin flex gap-1.5 overflow-x-auto pb-1">
      {entries.map((entry) => (
        <div key={entry.key} className="flex min-w-11 flex-col items-stretch gap-1">
          <span className="flex h-8 items-center justify-center rounded-md border border-line bg-surface px-2 font-mono text-sm font-semibold text-ink-2">
            {entry.key}
          </span>
          <span
            className={cx(
              'flex h-10 items-center justify-center rounded-md border px-2 font-mono text-lg font-semibold tabular-nums transition-colors duration-200',
              boxClass[entry.tone ?? 'idle'],
            )}
          >
            {entry.value}
          </span>
        </div>
      ))}
    </div>
  );
}

/** A line of working, set in the data font. */
export function Working({ lines }: { lines: string[] }) {
  return (
    <div className="flex flex-col gap-1 font-mono text-base leading-relaxed text-ink">
      {lines.map((line, k) => (
        <span key={k} className="break-words">
          {line}
        </span>
      ))}
    </div>
  );
}
