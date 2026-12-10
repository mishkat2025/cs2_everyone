// The picture of an elliptic curve over a small prime field: a board p
// squares wide and p squares tall with every point of the curve on it, plus
// whatever the current step wants to show (labelled points, a line, a mirror).

import type { Chord, Curve, Mark, MarkTone, Point } from './curve';
import { mod } from './util';

const LEFT = 40;
const TOP = 44;
const SIZE = 600;
const RIGHT = 12;
const BOTTOM = 34;

const fill: Record<MarkTone, string> = {
  plain: 'var(--plain)',
  compare: 'var(--compare)',
  done: 'var(--done)',
  violet: 'var(--violet)',
  cyan: 'var(--cyan)',
  key: 'var(--key)',
  bar: 'var(--bar)',
};

export function CurvePlot({
  curve,
  points,
  marks,
  chord,
  reflect,
  onPick,
  label,
}: {
  curve: Curve;
  /** Every point of the curve except O. */
  points: { x: number; y: number }[];
  marks: Mark[];
  chord?: Chord;
  reflect?: { x: number; from: number; to: number };
  /** Called when the visitor clicks a point of the curve. */
  onPick?: (point: Point) => void;
  label: string;
}) {
  const { p } = curve;
  const cell = SIZE / p;
  const cx = (x: number) => LEFT + (x + 0.5) * cell;
  const cy = (y: number) => TOP + (p - y - 0.5) * cell;
  const gridEvery = p <= 31 ? 1 : 10;
  const tickEvery = p <= 17 ? 1 : p <= 31 ? 2 : 10;
  const dot = Math.max(3.5, Math.min(cell * 0.5, 11));
  const big = Math.max(10, Math.min(cell * 0.9, 22));
  const numbers = Array.from({ length: p }, (_, i) => i);

  // Marks that share a square are drawn once, with their labels joined.
  const grouped = new Map<string, { point: Point; labels: string[]; tone: MarkTone }>();
  for (const mark of marks) {
    const key = mark.point ? `${mark.point.x},${mark.point.y}` : 'O';
    const group = grouped.get(key);
    if (group) {
      group.labels.push(mark.label);
      group.tone = mark.tone;
    } else grouped.set(key, { point: mark.point, labels: [mark.label], tone: mark.tone });
  }
  const atInfinity = grouped.get('O');

  const chordDots =
    chord === undefined
      ? []
      : 'column' in chord
        ? numbers.map((y) => ({ x: chord.column, y }))
        : numbers.map((x) => ({ x, y: mod(chord.slope * x + chord.intercept, p) }));

  return (
    <svg viewBox={`0 0 ${LEFT + SIZE + RIGHT} ${TOP + SIZE + BOTTOM}`} className="block w-full" role="img" aria-label={label}>
      {/* The point at infinity has no square on the board, so it gets a box of its own above it. */}
      <rect
        x={LEFT}
        y={10}
        width={22}
        height={22}
        rx={3}
        fill={atInfinity ? fill[atInfinity.tone] : 'none'}
        stroke="var(--line-strong)"
        strokeDasharray={atInfinity ? undefined : '4 3'}
        style={{ transition: 'fill 0.2s' }}
      />
      <text x={LEFT + 30} y={21} dominantBaseline="central" fontFamily="var(--font-sans)" fontSize={16} fill="var(--ink-2)">
        O, the point at infinity
        {atInfinity && (
          <tspan fontFamily="var(--font-mono)" fontWeight={700} fill="var(--ink)">
            {`  ${atInfinity.labels.join(', ')}`}
          </tspan>
        )}
      </text>

      {/* The board. */}
      <rect x={LEFT} y={TOP} width={SIZE} height={SIZE} fill="var(--sunken)" stroke="var(--line-strong)" />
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
            <text x={cx(i)} y={TOP + SIZE + 20} textAnchor="middle">
              {i}
            </text>
            <text x={LEFT - 7} y={cy(i)} textAnchor="end" dominantBaseline="central">
              {i}
            </text>
          </g>
        ))}

      {/* Points come in pairs (x, y) and (x, p − y): mirror images about this line. */}
      <line
        x1={LEFT}
        y1={TOP + (p / 2 - 0.5) * cell}
        x2={LEFT + SIZE}
        y2={TOP + (p / 2 - 0.5) * cell}
        stroke="var(--line-strong)"
        strokeDasharray="6 5"
      />

      {chordDots.map((d) => (
        <rect key={`${d.x},${d.y}`} x={cx(d.x) - dot * 0.3} y={cy(d.y) - dot * 0.3} width={dot * 0.6} height={dot * 0.6} fill="var(--cyan)" />
      ))}

      {points.map((point) => (
        <rect
          key={`${point.x},${point.y}`}
          x={cx(point.x) - dot / 2}
          y={cy(point.y) - dot / 2}
          width={dot}
          height={dot}
          rx={1}
          fill="var(--muted)"
        />
      ))}

      {reflect && (
        <line
          x1={cx(reflect.x)}
          y1={cy(reflect.from)}
          x2={cx(reflect.x)}
          y2={cy(reflect.to)}
          stroke="var(--violet)"
          strokeWidth={2}
          strokeDasharray="5 4"
        />
      )}

      {[...grouped.values()].map((group) => {
        if (!group.point) return null;
        const x = cx(group.point.x);
        const y = cy(group.point.y);
        // Labels sit to the right of the square, or to the left near the right edge.
        const left = x > LEFT + SIZE * 0.72;
        const below = y < TOP + 26;
        return (
          <g key={`${group.point.x},${group.point.y}`}>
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

      {/* Invisible, larger squares over the points make them easy to click. */}
      {onPick &&
        points.map((point) => (
          <rect
            key={`${point.x},${point.y}`}
            x={cx(point.x) - Math.max(cell, 8) / 2}
            y={cy(point.y) - Math.max(cell, 8) / 2}
            width={Math.max(cell, 8)}
            height={Math.max(cell, 8)}
            fill="none"
            pointerEvents="all"
            style={{ cursor: 'pointer' }}
            onClick={() => onPick(point)}
          >
            <title>{`(${point.x}, ${point.y})`}</title>
          </rect>
        ))}
    </svg>
  );
}
