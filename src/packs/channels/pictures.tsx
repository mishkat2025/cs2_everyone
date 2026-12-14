// The pictures the secure-channel pages share: a sequence diagram (parties
// across the top, time running down, one row per step), the columns that
// show what each party holds, and a strip of bytes.

import { useEffect, useRef, type ReactNode } from 'react';
import { getMotionPreference } from '../../motion';
import { cx } from '../../components/ui';
import { Tag } from '../../structures/parts';
import type { Holding, SeqRow, SeqTone } from './seq';
import { bytesText, hex2 } from './toy';

/* ---------- sequence diagram ---------- */

const WIDTH = 680;
const ROW = 58;
const TOP = 8;

const strokeOf: Record<SeqTone, string> = {
  plain: 'var(--plain)',
  cipher: 'var(--cipher)',
  key: 'var(--key)',
  danger: 'var(--danger)',
  neutral: 'var(--line-strong)',
};

export interface Lane {
  name: string;
  /** One or two words under the name: who this is. */
  sub: string;
  /** Draws the lane in the attacker's colour. */
  attacker?: boolean;
}

/**
 * Draws the rows up to `shown`. The newest one is marked as the current step
 * and kept in view: the box scrolls itself, not the page. Messages that have
 * not happened yet are faint dashed lines, so the shape of what is still to
 * come is visible without giving the values away.
 */
export function SequenceDiagram({ lanes, rows, shown, label }: { lanes: Lane[]; rows: SeqRow[]; shown: number; label: string }) {
  const scroller = useRef<HTMLDivElement>(null);
  const header = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const box = scroller.current;
    if (!box) return;
    if (shown === 0) {
      box.scrollTop = 0;
      return;
    }
    const row = box.querySelector('[data-current="true"]');
    if (!row) return;
    const rowBox = row.getBoundingClientRect();
    const frame = box.getBoundingClientRect();
    const headerHeight = header.current?.offsetHeight ?? 0;
    if (rowBox.top < frame.top + headerHeight || rowBox.bottom > frame.bottom) {
      box.scrollTo({ top: Math.max(0, box.scrollTop + rowBox.top - frame.top - box.clientHeight / 2), behavior: getMotionPreference() === 'full' ? 'smooth' : 'auto' });
    }
  }, [shown, rows]);

  const count = lanes.length;
  const x = (lane: number) => (WIDTH * (lane + 0.5)) / count;
  const height = TOP + rows.length * ROW + 8;
  const noteWidth = Math.min(300, WIDTH / count - 14);

  /** A box of one or two lines, centred on `centre`. */
  const box = (centre: number, width: number, top: number, lines: string[], tone: SeqTone) => {
    const boxHeight = lines.length > 1 ? 46 : 30;
    const left = centre - width / 2;
    const y = top + (ROW - boxHeight) / 2;
    return (
      <>
        <rect x={left} y={y} width={width} height={boxHeight} rx={4} fill="var(--raised)" stroke={strokeOf[tone]} strokeWidth={1.5} />
        {tone !== 'neutral' && <rect x={left} y={y} width={5} height={boxHeight} rx={2} fill={strokeOf[tone]} />}
        {lines.map((line, i) => (
          <text
            key={i}
            x={centre + (tone === 'neutral' ? 0 : 2)}
            y={top + ROW / 2 + (i - (lines.length - 1) / 2) * 18}
            textAnchor="middle"
            dominantBaseline="central"
            fontFamily="var(--font-mono)"
            fontSize={13}
            fontWeight={i === 0 ? 600 : 400}
            fill="var(--ink)"
          >
            {line}
          </text>
        ))}
      </>
    );
  };

  return (
    <div ref={scroller} className="stage-grid scroll-thin max-h-[36rem] min-w-0 overflow-auto rounded-xl border border-line">
      <div className="min-w-[620px]">
        <div
          ref={header}
          className="sticky top-0 z-10 grid border-b border-line bg-sunken"
          style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}
        >
          {lanes.map((lane) => (
            <div key={lane.name} className="flex flex-col items-center gap-0.5 px-2 py-2.5">
              <span
                className={cx(
                  'rounded-md border px-3 py-0.5 text-base font-bold text-ink',
                  lane.attacker ? 'border-danger bg-danger-soft' : 'border-line-strong bg-raised',
                )}
              >
                {lane.name}
              </span>
              <span className="text-sm text-muted">{lane.sub}</span>
            </div>
          ))}
        </div>

        <svg viewBox={`0 0 ${WIDTH} ${height}`} className="block w-full" role="img" aria-label={label}>
          {lanes.map((lane, i) => (
            <line key={lane.name} x1={x(i)} y1={0} x2={x(i)} y2={height} stroke="var(--line-strong)" strokeWidth={1.5} strokeDasharray="3 6" />
          ))}

          {rows.map((row, i) => {
            const top = TOP + i * ROW;
            const revealed = i < shown;
            const current = i === shown - 1;
            const arrowY = top + 31;

            let ghost: ReactNode = null;
            let drawing: ReactNode;
            if (row.kind === 'message') {
              const from = x(row.from);
              const to = x(row.to);
              const dir = to > from ? 1 : -1;
              const middle = (from + to) / 2;
              ghost = (
                <line
                  x1={from + 6 * dir}
                  y1={arrowY}
                  x2={to - 6 * dir}
                  y2={arrowY}
                  stroke="var(--line-strong)"
                  strokeWidth={1.5}
                  strokeDasharray="2 7"
                  style={{ opacity: revealed ? 0 : 0.8, transition: 'opacity 0.25s' }}
                />
              );
              drawing = (
                <>
                  <circle cx={from} cy={arrowY} r={4} fill={strokeOf[row.tone]} />
                  <line x1={from} y1={arrowY} x2={to - 10 * dir} y2={arrowY} stroke={strokeOf[row.tone]} strokeWidth={current ? 3.5 : 2.5} />
                  <polygon
                    points={`${to - 2 * dir},${arrowY} ${to - 13 * dir},${arrowY - 6} ${to - 13 * dir},${arrowY + 6}`}
                    fill={strokeOf[row.tone]}
                  />
                  {/* The dark outline keeps the words readable where they cross a dashed lifeline. */}
                  <text
                    x={middle}
                    y={top + 19}
                    textAnchor="middle"
                    fontFamily="var(--font-mono)"
                    fontSize={13}
                    fontWeight={600}
                    fill="var(--ink)"
                    stroke="var(--sunken)"
                    strokeWidth={5}
                    paintOrder="stroke"
                  >
                    {row.label}
                  </text>
                  <text
                    x={middle}
                    y={top + 49}
                    textAnchor="middle"
                    fontFamily="var(--font-sans)"
                    fontSize={12.5}
                    fill="var(--muted)"
                    stroke="var(--sunken)"
                    strokeWidth={5}
                    paintOrder="stroke"
                  >
                    {row.sub}
                  </text>
                </>
              );
            } else if (row.kind === 'note') {
              drawing = box(x(row.lane), noteWidth, top, row.lines, row.tone);
            } else {
              drawing = box(WIDTH / 2, WIDTH - 40, top, row.lines, row.tone);
            }

            return (
              <g key={i} data-current={current}>
                <rect
                  x={4}
                  y={top + 2}
                  width={WIDTH - 8}
                  height={ROW - 4}
                  rx={5}
                  fill="var(--compare)"
                  stroke="var(--compare)"
                  strokeWidth={1}
                  style={{ fillOpacity: current ? 0.14 : 0, strokeOpacity: current ? 1 : 0, transition: 'fill-opacity 0.2s, stroke-opacity 0.2s' }}
                />
                {ghost}
                <g style={{ opacity: revealed ? 1 : 0, transition: 'opacity 0.25s' }}>{drawing}</g>
              </g>
            );
          })}
        </svg>
      </div>
    </div>
  );
}

/* ---------- what each party holds ---------- */

// Written out in full so Tailwind can see the class names.
const valueTone: Record<Holding['tone'], string> = {
  plain: 'border-plain bg-plain-soft',
  cipher: 'border-cipher bg-cipher-soft',
  key: 'border-key bg-key-soft',
  danger: 'border-danger bg-danger-soft',
};

const columnsFor: Record<number, string> = {
  1: '',
  2: '@md:grid-cols-2',
  3: '@xl:grid-cols-3',
};

/**
 * One column per party, listing the values it holds at this step. The values
 * gained in this very step are marked. The columns sit side by side only when
 * the box they are in is wide enough (a container query), otherwise they stack.
 */
export function Holdings({ parties, items, step }: { parties: Lane[]; items: Holding[]; step: number }) {
  return (
    <div className="@container min-w-0">
      <div className={cx('grid gap-3', columnsFor[parties.length])}>
        {parties.map((party, index) => {
          const mine = items.filter((item) => item.party === index && item.since <= step);
          return (
            <div key={party.name} className={cx('min-w-0 rounded-lg border bg-sunken p-3', party.attacker ? 'border-danger' : 'border-line')}>
              <h3 className="m-0 text-sm font-bold text-ink">{party.name} holds</h3>
              <p className="m-0 mb-2 text-sm text-muted">{party.sub}</p>
              {mine.length === 0 ? (
                <p className="m-0 text-sm text-muted">Nothing yet</p>
              ) : (
                <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
                  {mine.map((item) => {
                    const gone = item.gone !== undefined && item.gone <= step;
                    const fresh = step > 0 && (item.since === step || item.gone === step);
                    return (
                      <li
                        key={item.label}
                        className={cx(
                          '-mx-1 flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 rounded-sm px-1 py-0.5 transition-colors duration-200',
                          fresh && 'bg-accent-soft',
                        )}
                      >
                        <span className="text-sm text-ink-2">{item.label}</span>
                        <span className="flex items-center gap-1.5">
                          {gone && <span className="text-sm text-muted">deleted</span>}
                          <span
                            className={cx(
                              'rounded-sm border px-1.5 font-mono text-sm leading-6 font-semibold text-ink tabular-nums transition-colors duration-200',
                              gone ? 'border-dashed border-line-strong line-through opacity-60' : valueTone[item.tone],
                            )}
                          >
                            {item.value}
                          </span>
                        </span>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

/* ---------- bytes ---------- */

const byteTone: Record<'plain' | 'cipher' | 'danger', string> = {
  plain: 'border-plain bg-plain-soft',
  cipher: 'border-cipher bg-cipher-soft',
  danger: 'border-danger bg-danger-soft',
};

/**
 * A row of bytes, one box each. Readable bytes are shown as their characters,
 * encrypted ones as two hex digits.
 */
export function ByteStrip({ bytes, tone, show }: { bytes: number[]; tone: 'plain' | 'cipher' | 'danger'; show: 'text' | 'hex' }) {
  const spoken = show === 'text' ? `The text: ${bytesText(bytes)}` : `${bytes.length} encrypted bytes: ${bytes.map(hex2).join(' ')}`;
  return (
    <div className="flex flex-wrap gap-0.5" role="img" aria-label={spoken}>
      {bytes.map((byte, i) => (
        <span
          key={i}
          className={cx(
            'flex h-8 w-7 items-center justify-center rounded-sm border font-mono text-sm font-semibold text-ink transition-colors duration-200',
            byteTone[tone],
          )}
        >
          {show === 'text' ? bytesText([byte]) : hex2(byte)}
        </span>
      ))}
    </div>
  );
}

/** A labelled line in a list of stages: a name, a Tag for the newest one, and the picture of the data. */
export function StageRow({ title, hint, current, children }: { title: string; hint?: string; current?: boolean; children: ReactNode }) {
  return (
    <div className={cx('rounded-md border px-3 py-2 transition-colors duration-200', current ? 'border-accent bg-accent-soft' : 'border-line bg-surface')}>
      <div className="mb-1.5 flex flex-wrap items-center gap-x-2 gap-y-1">
        <span className="text-sm font-semibold text-ink">{title}</span>
        {current && <Tag>now</Tag>}
        {hint && <span className="text-sm text-muted">{hint}</span>}
      </div>
      {children}
    </div>
  );
}
