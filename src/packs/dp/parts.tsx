// Small drawing pieces the dynamic programming pages share: the board a
// picture sits on, the row of example buttons, the colour key of the table,
// and a row of boxes for an answer that is read out a piece at a time.

import type { ReactNode } from 'react';
import { PresetButton, Swatch, cx } from '../../components/ui';

/** The squared board a picture is drawn on. Wide pictures scroll inside it on a narrow screen. */
export function Board({ children, caption }: { children: ReactNode; caption?: ReactNode }) {
  return (
    <div className="stage-grid min-w-0 rounded-xl border border-line">
      <div className="scroll-thin overflow-x-auto px-3 py-4 sm:px-4 sm:py-5">{children}</div>
      {caption && <p className="m-0 max-w-[72ch] px-4 pb-4 text-sm text-muted">{caption}</p>}
    </div>
  );
}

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

/** The colour key for a table: the swatches every table topic uses, plus any of its own. */
export function TableLegend({ readLabel = 'Read from', pathLabel = 'Walked back', children }: { readLabel?: string; pathLabel?: string; children?: ReactNode }) {
  return (
    <>
      <Swatch className="bg-compare">Working out</Swatch>
      <Swatch className="bg-plain">{readLabel}</Swatch>
      <Swatch className="border border-line-strong bg-raised">Filled in</Swatch>
      <Swatch className="bg-done">{pathLabel}</Swatch>
      {children}
    </>
  );
}

export type BoxTone = 'empty' | 'idle' | 'current' | 'read' | 'done' | 'danger';

// Written out in full so Tailwind can see the class names.
const boxClass: Record<BoxTone, string> = {
  empty: 'border-dashed border-line-strong text-muted',
  idle: 'border-line-strong bg-raised text-ink',
  current: 'border-compare bg-compare text-on-signal',
  read: 'border-plain bg-plain text-on-signal',
  done: 'border-done bg-done text-on-signal',
  danger: 'border-danger bg-danger-soft text-ink',
};

/** One value in a square box, coloured by what it is in this step. */
export function Box({ children, tone = 'idle', sub, wide }: { children?: ReactNode; tone?: BoxTone; sub?: ReactNode; wide?: boolean }) {
  return (
    <span className="flex flex-col items-center gap-1">
      <span
        className={cx(
          'flex h-11 items-center justify-center rounded-md border px-1.5 font-mono text-lg font-semibold tabular-nums transition-colors duration-200',
          wide ? 'min-w-14' : 'min-w-11',
          boxClass[tone],
        )}
      >
        {children}
      </span>
      {sub !== undefined && <span className="font-mono text-xs text-muted">{sub}</span>}
    </span>
  );
}
