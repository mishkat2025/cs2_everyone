// Drawing pieces the numbers pages share: the row of example buttons, a
// labelled whole-number box, a number in a box, and the board pictures sit on.

import type { ReactNode } from 'react';
import { Field, PresetButton, cx, inputClass, type Tone } from '../../components/ui';
import { Tag } from '../../structures/parts';

/** The "Try an example" buttons of an input card. */
export function Examples<T extends { label: string }>({ presets, onPick }: { presets: T[]; onPick: (preset: T) => void }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <p className="m-0 mb-2 text-sm font-medium text-ink">Try an example</p>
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

/** A labelled text box for a whole number. Kept as text so it can be empty or wrong while the visitor types. */
export function IntField({
  label,
  value,
  onChange,
  help,
  tone,
  wide,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  help?: string;
  tone?: Tone;
  /** For numbers with many digits. */
  wide?: boolean;
}) {
  return (
    <Field label={label} help={help} tone={tone} className={wide ? 'max-w-72' : 'max-w-60'}>
      <input
        type="text"
        inputMode="numeric"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        spellCheck={false}
        autoComplete="off"
        className={cx(inputClass, wide ? 'w-56' : 'w-32')}
      />
    </Field>
  );
}

/** The squared board a picture is drawn on. Wide pictures scroll inside it on a narrow screen. */
export function Board({ children, caption }: { children: ReactNode; caption?: ReactNode }) {
  return (
    <div className="stage-grid min-w-0 rounded-xl border border-line">
      <div className="scroll-thin overflow-x-auto px-3 py-4 sm:px-5 sm:py-5">{children}</div>
      {caption && <p className="m-0 max-w-[72ch] px-4 pb-4 text-sm text-muted sm:px-5">{caption}</p>}
    </div>
  );
}

export type BoxTone = 'waiting' | 'idle' | 'current' | 'plain' | 'cipher' | 'key' | 'done' | 'danger' | 'violet' | 'cyan';

// Written out in full so Tailwind can see the class names.
export const boxTone: Record<BoxTone, string> = {
  waiting: 'border-dashed border-line-strong text-muted',
  idle: 'border-line-strong bg-raised text-ink',
  current: 'border-compare bg-compare text-on-signal',
  plain: 'border-plain bg-plain-soft text-ink',
  cipher: 'border-cipher bg-cipher-soft text-ink',
  key: 'border-key bg-key-soft text-ink',
  done: 'border-done bg-done text-on-signal',
  danger: 'border-danger bg-danger text-on-signal',
  violet: 'border-violet bg-violet-soft text-ink',
  cyan: 'border-cyan bg-cyan-soft text-ink',
};

/** A number in a box with its name above. Without a value the box is dashed and shows a question mark. */
export function NumBox({ label, value, tone = 'idle', tag }: { label: ReactNode; value?: ReactNode; tone?: BoxTone; tag?: string }) {
  const empty = value === undefined;
  return (
    <div className="min-w-0">
      <div className="mb-1 flex min-h-5 flex-wrap items-center gap-1.5">
        <span className="font-mono text-sm text-ink-2">{label}</span>
        {tag && <Tag>{tag}</Tag>}
      </div>
      <div
        className={cx(
          'flex h-11 min-w-16 items-center justify-center rounded-lg border px-3 font-mono text-base font-semibold tabular-nums transition-colors duration-200',
          boxTone[empty ? 'waiting' : tone],
        )}
      >
        {empty ? '?' : value}
      </div>
    </div>
  );
}
