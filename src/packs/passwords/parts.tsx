// Drawing pieces shared by the password pages: a labelled switch, the small
// word that names a state, the row of examples, and a time axis on a log
// scale with one bar per row.

import type { ReactNode } from 'react';
import { Segmented, cx } from '../../components/ui';
import { TIME_MARKS, logPosition } from './units';

type OnOffId = 'off' | 'on';
const ON_OFF: { id: OnOffId; label: string }[] = [
  { id: 'off', label: 'Off' },
  { id: 'on', label: 'On' },
];

/** A two-way switch with its name above and a hint below, for turning a defence on. */
export function OnOff({ label, help, on, onChange }: { label: string; help?: string; on: boolean; onChange: (on: boolean) => void }) {
  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      <Segmented label={label} options={ON_OFF} current={on ? 'on' : 'off'} onChange={(id) => onChange(id === 'on')} />
      {help && <span className="mt-1.5 block max-w-[40ch] text-sm text-muted">{help}</span>}
    </div>
  );
}

/** A choice between a few named options, with its name above. Scrolls sideways if the screen is too narrow. */
export function Choice<T extends string>({
  label,
  help,
  options,
  current,
  onChange,
}: {
  label: string;
  help?: string;
  options: { id: T; label: string }[];
  current: T;
  onChange: (id: T) => void;
}) {
  return (
    <div className="min-w-0">
      <span className="mb-1.5 block text-sm font-medium text-ink">{label}</span>
      <div className="scroll-thin max-w-full overflow-x-auto">
        <Segmented label={label} options={options} current={current} onChange={onChange} />
      </div>
      {help && <span className="mt-1.5 block max-w-[44ch] text-sm text-muted">{help}</span>}
    </div>
  );
}

export type MarkTone = 'now' | 'good' | 'bad' | 'quiet';

/** The small word on a box that says what state it is in, so colour is never the only clue. */
export function Mark({ tone, children }: { tone: MarkTone; children: ReactNode }) {
  return (
    <span
      className={cx(
        'inline-block rounded-sm px-1.5 font-mono text-xs leading-5 font-semibold whitespace-nowrap',
        tone === 'now' && 'bg-compare text-on-signal',
        tone === 'good' && 'bg-done text-on-signal',
        tone === 'bad' && 'bg-danger text-on-signal',
        tone === 'quiet' && 'border border-line-strong text-ink-2',
      )}
    >
      {children}
    </span>
  );
}

/** A row of presets under the inputs, with the usual heading. */
export function Presets({ children }: { children: ReactNode }) {
  return (
    <div className="mt-5 border-t border-line pt-4">
      <span className="mb-2 block text-sm font-medium text-ink">Try an example</span>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

/* ---------- Time on a log scale ---------- */

export type BarTone = 'bad' | 'good' | 'now' | 'idle';

// Written out in full so Tailwind can see the class names.
const barFill: Record<BarTone, string> = {
  bad: 'bg-danger',
  good: 'bg-done',
  now: 'bg-compare',
  idle: 'bg-bar',
};

export interface TimeRow {
  key: string;
  label: string;
  /** A second line under the label, for example the guessing speed. */
  sub?: string;
  /** How long, in seconds. Infinity fills the whole axis. */
  seconds: number;
  /** The same thing in words, shown beside the bar. */
  text: string;
  tone: BarTone;
  /** A word for the state, so that colour is not the only clue. */
  mark?: { tone: MarkTone; text: string };
  /** Rows not reached yet are drawn empty. */
  hidden?: boolean;
  /** Draws a frame around the row: the one the page is talking about. */
  current?: boolean;
}

/** One second on the left, far past the age of the universe on the right. */
const AXIS_MIN = 1;
const AXIS_MAX = 1e19;
const percent = (seconds: number) => `${(logPosition(seconds, AXIS_MIN, AXIS_MAX) * 100).toFixed(2)}%`;

/**
 * Bars on a shared time axis where every mark is many times the one before
 * (a log scale), so that a second and a million years fit in one picture.
 */
export function TimeScale({ rows, label }: { rows: TimeRow[]; label: string }) {
  return (
    <div role="img" aria-label={label} className="stage-grid min-w-0 rounded-xl border border-line p-4">
      <div className="flex flex-col gap-3">
        {rows.map((row) => (
          <div
            key={row.key}
            className={cx(
              'grid items-center gap-x-4 gap-y-1.5 rounded-lg border px-3 py-2 transition-colors duration-200 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]',
              row.current ? 'border-compare bg-raised' : 'border-transparent',
            )}
          >
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-semibold text-ink">{row.label}</span>
                {row.mark && !row.hidden && <Mark tone={row.mark.tone}>{row.mark.text}</Mark>}
              </div>
              {row.sub && <div className="text-sm text-muted">{row.sub}</div>}
              <div className="font-mono text-base font-semibold text-ink">{row.hidden ? '?' : row.text}</div>
            </div>
            <div className="relative h-8 min-w-0 overflow-hidden rounded-md border border-line bg-sunken">
              {TIME_MARKS.map((mark) => (
                <span key={mark.label} className="absolute inset-y-0 w-px bg-line-strong" style={{ left: percent(mark.seconds) }} />
              ))}
              <span
                className={cx('absolute inset-y-1.5 left-0 min-w-1 rounded-sm transition-[width] duration-300', barFill[row.tone])}
                style={{ width: row.hidden ? '0%' : percent(row.seconds) }}
              />
            </div>
          </div>
        ))}

        {/* The names of the marks, on three lines so that they do not run into each other on a phone: the long last
            name gets a line of its own. */}
        <div className="grid gap-x-4 px-3 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)]">
          <span className="hidden text-sm text-muted md:block">Time to finish, each mark many times the last</span>
          <div className="min-w-0">
            {[0, 1, 2].map((line) => (
              <div key={line} className="relative h-5">
                {TIME_MARKS.map((mark, i) => {
                  if ((i === TIME_MARKS.length - 1 ? 2 : i % 2) !== line) return null;
                  const first = i === 0;
                  const last = i === TIME_MARKS.length - 1;
                  return (
                    <span
                      key={mark.label}
                      className={cx(
                        'absolute top-0 font-mono text-xs whitespace-nowrap text-muted',
                        !first && !last && '-translate-x-1/2',
                        last && '-translate-x-full',
                      )}
                      style={{ left: percent(mark.seconds) }}
                    >
                      {mark.label}
                    </span>
                  );
                })}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
