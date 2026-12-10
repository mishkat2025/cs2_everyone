// A bar chart of how often each letter appears, built from plain HTML and CSS.
// Two of these are stacked on the "Break it" tab: typical English above, the
// ciphertext below, on the same scale so their shapes can be compared.

import { useState } from 'react';
import { cx, dotTone } from './ui';

interface Props {
  title: string;
  subtitle: string;
  /** One label per bar, for example a-z. */
  labels: string[];
  /** Height of each bar, in percent of all letters. */
  values: number[];
  /** Raw counts, shown in the tooltip and table when given. */
  counts?: number[];
  tone: 'plain' | 'cipher';
  /** Top of the scale, shared by both charts. */
  yMax: number;
  /** Index of a bar to label with its value. */
  highlight?: number;
}

const PLOT_HEIGHT = 240;

export function FrequencyChart({ title, subtitle, labels, values, counts, tone, yMax, highlight }: Props) {
  const [hovered, setHovered] = useState<number | null>(null);
  const ticks = Array.from({ length: yMax / 5 + 1 }, (_, i) => i * 5);
  const describe = (i: number) =>
    counts ? `${counts[i]} ${counts[i] === 1 ? 'time' : 'times'} (${values[i].toFixed(1)}%)` : `${values[i].toFixed(1)}%`;

  return (
    <figure className="m-0 min-w-0">
      <figcaption className="mb-3">
        <div className="flex items-center gap-2 text-base font-semibold text-ink">
          <span className={cx('h-3 w-3 rounded-sm', dotTone[tone])} />
          {title}
        </div>
        <p className="m-0 mt-0.5 text-sm text-muted">{subtitle}</p>
      </figcaption>

      {/* The bars are read out one by one in the table below, so the picture itself is one image to a screen reader. */}
      <div
        className="stage-grid flex rounded-xl border border-line px-2 pt-8 pb-3 sm:px-4"
        role="img"
        aria-label={`${title}: one bar for each letter. ${subtitle}.${
          highlight === undefined ? '' : ` The bar for ${labels[highlight]} is marked at ${values[highlight].toFixed(1)}%.`
        }`}
      >
        {/* y axis labels */}
        <div className="relative w-10 shrink-0" style={{ height: PLOT_HEIGHT }}>
          {ticks.map((tick) => (
            <span
              key={tick}
              className="absolute right-2 translate-y-1/2 font-mono text-xs text-muted tabular-nums sm:text-sm"
              style={{ bottom: (tick / yMax) * PLOT_HEIGHT }}
            >
              {tick}%
            </span>
          ))}
        </div>

        <div className="min-w-0 flex-1">
          <div className="relative" style={{ height: PLOT_HEIGHT }} onMouseLeave={() => setHovered(null)}>
            {/* gridlines */}
            {ticks.map((tick) => (
              <div
                key={tick}
                className={cx('absolute inset-x-0 border-t', tick === 0 ? 'border-line-strong' : 'border-line')}
                style={{ bottom: (tick / yMax) * PLOT_HEIGHT }}
              />
            ))}

            {/* bars: each column is a hover target as tall as the plot */}
            <div className="absolute inset-0 flex">
              {values.map((value, i) => (
                <div
                  key={i}
                  className="relative flex h-full flex-1 items-end justify-center px-px sm:px-1"
                  onMouseEnter={() => setHovered(i)}
                >
                  {i === highlight && (
                    <span
                      className={cx(
                        'absolute font-mono text-sm font-semibold whitespace-nowrap text-ink tabular-nums',
                        // The first and last bars keep their label inside the chart.
                        i === 0 && 'left-0',
                        i === values.length - 1 && 'right-0',
                      )}
                      style={{ bottom: (value / yMax) * PLOT_HEIGHT + 4 }}
                    >
                      {value.toFixed(1)}%
                    </span>
                  )}
                  <div
                    className={cx(
                      'w-full max-w-14 rounded-t-sm transition-[height,opacity] duration-300',
                      dotTone[tone],
                      hovered !== null && hovered !== i && 'opacity-50',
                    )}
                    style={{ height: (value / yMax) * PLOT_HEIGHT }}
                  />
                </div>
              ))}
            </div>

            {hovered !== null && (
              <div
                className="pointer-events-none absolute z-10 -translate-x-1/2 rounded-md border border-line-strong bg-raised px-2.5 py-1 text-sm whitespace-nowrap text-ink"
                style={{
                  left: `${Math.min(Math.max(((hovered + 0.5) / values.length) * 100, 12), 88)}%`,
                  bottom: Math.min((values[hovered] / yMax) * PLOT_HEIGHT + 8, PLOT_HEIGHT - 28),
                }}
              >
                <span className="font-mono font-semibold">{labels[hovered]}</span>
                <span className="ml-2 text-ink-2">{describe(hovered)}</span>
              </div>
            )}
          </div>

          {/* x axis labels */}
          <div className="mt-1.5 flex">
            {labels.map((label, i) => (
              <span
                key={i}
                className={cx(
                  'flex-1 text-center font-mono text-xs sm:text-base',
                  i === highlight ? 'font-bold text-ink' : 'text-ink-2',
                )}
              >
                {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      <details className="mt-2 text-sm text-ink-2">
        <summary className="cursor-pointer select-none">Show as a table</summary>
        <table className="mt-2 border-collapse tabular-nums">
          <thead>
            <tr className="text-left">
              <th className="border-b border-line py-1 pr-8 font-medium">Letter</th>
              {counts && <th className="border-b border-line py-1 pr-8 font-medium">Count</th>}
              <th className="border-b border-line py-1 font-medium">Share</th>
            </tr>
          </thead>
          <tbody>
            {labels.map((label, i) => (
              <tr key={i}>
                <td className="py-0.5 pr-8 font-mono">{label}</td>
                {counts && <td className="py-0.5 pr-8 font-mono">{counts[i]}</td>}
                <td className="py-0.5 font-mono">{values[i].toFixed(1)}%</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </figure>
  );
}
