// The picture for secret sharing: a board p squares wide and p tall, with a
// polynomial modulo p drawn as one point per column, and labelled points on
// top (the secret at x = 0, the shares, a guess).

import { cx } from '../../components/ui';

export type PlotTone = 'plain' | 'key' | 'done' | 'danger' | 'compare' | 'bar' | 'cyan' | 'violet';

export interface PlotMark {
  x: number;
  y: number;
  label: string;
  tone: PlotTone;
}

const fill: Record<PlotTone, string> = {
  plain: 'var(--plain)',
  key: 'var(--key)',
  done: 'var(--done)',
  danger: 'var(--danger)',
  compare: 'var(--compare)',
  bar: 'var(--bar)',
  cyan: 'var(--cyan)',
  violet: 'var(--violet)',
};

const LEFT = 40;
const TOP = 12;
const SIZE = 600;
const RIGHT = 12;
const BOTTOM = 34;

export function SharePlot({
  p,
  curve,
  overlay,
  overlayTone = 'cyan',
  marks,
  label,
  className,
}: {
  p: number;
  /** f(x) for x = 0 .. p − 1, drawn as small grey squares. */
  curve?: number[];
  /** A second polynomial, drawn as hollow squares on top. */
  overlay?: number[];
  overlayTone?: PlotTone;
  marks: PlotMark[];
  label: string;
  className?: string;
}) {
  const cell = SIZE / p;
  const cx_ = (x: number) => LEFT + (x + 0.5) * cell;
  const cy = (y: number) => TOP + (p - y - 0.5) * cell;
  const gridEvery = p <= 31 ? 1 : 10;
  const tickEvery = p <= 17 ? 1 : p <= 31 ? 2 : 10;
  const dot = Math.max(3.5, Math.min(cell * 0.45, 10));
  const big = Math.max(10, Math.min(cell * 0.9, 22));
  const numbers = Array.from({ length: p }, (_, i) => i);

  // Marks on the same square are drawn once with their labels joined; the last tone wins.
  const grouped = new Map<string, { x: number; y: number; labels: string[]; tone: PlotTone }>();
  for (const mark of marks) {
    const key = `${mark.x},${mark.y}`;
    const group = grouped.get(key);
    if (group) {
      group.labels.push(mark.label);
      group.tone = mark.tone;
    } else grouped.set(key, { x: mark.x, y: mark.y, labels: [mark.label], tone: mark.tone });
  }

  return (
    <svg viewBox={`0 0 ${LEFT + SIZE + RIGHT} ${TOP + SIZE + BOTTOM}`} className={cx('block w-full', className)} role="img" aria-label={label}>
      <rect x={LEFT} y={TOP} width={SIZE} height={SIZE} fill="var(--sunken)" stroke="var(--line-strong)" />
      {/* The column x = 0, where the secret lives. */}
      <rect x={LEFT} y={TOP} width={cell} height={SIZE} className="fill-key-soft" />
      {numbers
        .filter((i) => i > 0 && i % gridEvery === 0)
        .map((i) => (
          <g key={i} stroke="var(--line)" strokeWidth={0.75}>
            <line x1={LEFT + i * cell} y1={TOP} x2={LEFT + i * cell} y2={TOP + SIZE} />
            <line x1={LEFT} y1={TOP + SIZE - i * cell} x2={LEFT + SIZE} y2={TOP + SIZE - i * cell} />
          </g>
        ))}
      {numbers
        .filter((i) => i % tickEvery === 0)
        .map((i) => (
          <g key={i} fontFamily="var(--font-mono)" fontSize={16} fill="var(--muted)">
            <text x={cx_(i)} y={TOP + SIZE + 20} textAnchor="middle">
              {i}
            </text>
            <text x={LEFT - 7} y={cy(i)} textAnchor="end" dominantBaseline="central">
              {i}
            </text>
          </g>
        ))}

      {curve?.map((y, x) => (
        <rect key={`c${x}`} x={cx_(x) - dot / 2} y={cy(y) - dot / 2} width={dot} height={dot} rx={1} fill="var(--muted)" />
      ))}
      {overlay?.map((y, x) => (
        <rect
          key={`o${x}`}
          x={cx_(x) - dot * 0.8}
          y={cy(y) - dot * 0.8}
          width={dot * 1.6}
          height={dot * 1.6}
          rx={1}
          fill="none"
          stroke={fill[overlayTone]}
          strokeWidth={2}
        />
      ))}

      {[...grouped.values()].map((group) => {
        const x = cx_(group.x);
        const y = cy(group.y);
        const left = x > LEFT + SIZE * 0.72;
        const below = y < TOP + 26;
        return (
          <g key={`${group.x},${group.y}`}>
            <rect
              x={x - big / 2}
              y={y - big / 2}
              width={big}
              height={big}
              rx={2}
              fill={fill[group.tone]}
              stroke="var(--ink)"
              strokeWidth={1.5}
              style={{ transition: 'fill 0.2s' }}
            />
            <text
              x={left ? x - big / 2 - 5 : x + big / 2 + 5}
              y={below ? y + big / 2 + 14 : y - big / 2 - 5}
              textAnchor={left ? 'end' : 'start'}
              fontFamily="var(--font-mono)"
              fontSize={16}
              fontWeight={700}
              fill="var(--ink)"
              stroke="var(--sunken)"
              strokeWidth={4}
              paintOrder="stroke"
            >
              {group.labels.join(', ')}
            </text>
          </g>
        );
      })}
    </svg>
  );
}
