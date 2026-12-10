// The plane the two geometry pages draw on: a square board with a grid and
// numbered axes, the points as dots with their letter names, and whatever
// lines a step adds underneath them. When editable, clicking an empty spot
// adds a point and dragging a point moves it. y goes up, as in maths.

import { useRef, useState, type ReactNode, type PointerEvent } from 'react';

export const VIEW = 600;
const PAD = 40;
const DOT = 8;

export interface PlanePoint {
  x: number;
  y: number;
}

export type DotTone = 'idle' | 'wait' | 'current' | 'done' | 'danger' | 'faded';

const dotFill: Record<DotTone, string> = {
  idle: 'var(--raised)',
  wait: 'var(--plain)',
  current: 'var(--compare)',
  done: 'var(--done)',
  danger: 'var(--danger)',
  faded: 'var(--bar)',
};

/** Turns board coordinates (0 to size, y up) into picture coordinates. */
export function scaler(size: number) {
  const span = VIEW - 2 * PAD;
  return {
    sx: (x: number) => PAD + (x / size) * span,
    sy: (y: number) => VIEW - PAD - (y / size) * span,
    unit: span / size,
  };
}

export function Plane({
  points,
  size,
  label,
  tone,
  names,
  under,
  over,
  onChange,
  maxPoints,
}: {
  points: PlanePoint[];
  size: number;
  /** What the picture shows, for screen readers. */
  label: string;
  tone: (i: number) => DotTone;
  names: (i: number) => string;
  /** Lines and shapes drawn under the dots. */
  under?: ReactNode;
  /** Labels drawn over the dots. */
  over?: ReactNode;
  /** Set to make the board editable. */
  onChange?: (points: PlanePoint[]) => void;
  maxPoints: number;
}) {
  const svg = useRef<SVGSVGElement>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  const { sx, sy } = scaler(size);

  /** Where the pointer is on the board, rounded to whole numbers and kept on the board. */
  const boardAt = (event: PointerEvent): PlanePoint | undefined => {
    const box = svg.current?.getBoundingClientRect();
    if (!box || box.width === 0) return undefined;
    const px = ((event.clientX - box.left) / box.width) * VIEW;
    const py = ((event.clientY - box.top) / box.height) * VIEW;
    const span = VIEW - 2 * PAD;
    const clamp = (v: number) => Math.max(0, Math.min(size, Math.round(v)));
    return { x: clamp(((px - PAD) / span) * size), y: clamp(((VIEW - PAD - py) / span) * size) };
  };

  const add = (event: PointerEvent) => {
    if (!onChange || points.length >= maxPoints) return;
    const p = boardAt(event);
    if (!p || points.some((q) => q.x === p.x && q.y === p.y)) return;
    onChange([...points, p]);
  };

  const move = (event: PointerEvent) => {
    if (dragging === null || !onChange) return;
    const p = boardAt(event);
    if (!p) return;
    const old = points[dragging];
    if (!old || (old.x === p.x && old.y === p.y)) return;
    onChange(points.map((q, i) => (i === dragging ? p : q)));
  };

  const ticks = Array.from({ length: 11 }, (_, k) => (k * size) / 10);

  return (
    <svg
      ref={svg}
      viewBox={`0 0 ${VIEW} ${VIEW}`}
      className="mx-auto block w-full max-w-[44rem] touch-none select-none"
      role="img"
      aria-label={label}
      onPointerMove={move}
      onPointerUp={() => setDragging(null)}
      onPointerLeave={() => setDragging(null)}
    >
      <rect
        x={PAD}
        y={PAD}
        width={VIEW - 2 * PAD}
        height={VIEW - 2 * PAD}
        fill="var(--surface)"
        stroke="var(--line-strong)"
        strokeWidth={1.5}
        onPointerDown={add}
        style={{ cursor: onChange && points.length < maxPoints ? 'crosshair' : 'default' }}
      />
      {ticks.map((t) => (
        <g key={t} pointerEvents="none">
          <line x1={sx(t)} y1={PAD} x2={sx(t)} y2={VIEW - PAD} stroke="var(--line)" strokeWidth={1} />
          <line x1={PAD} y1={sy(t)} x2={VIEW - PAD} y2={sy(t)} stroke="var(--line)" strokeWidth={1} />
          <text x={sx(t)} y={VIEW - PAD + 20} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
            {t}
          </text>
          <text x={PAD - 8} y={sy(t)} textAnchor="end" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fill="var(--muted)">
            {t}
          </text>
        </g>
      ))}
      <g pointerEvents="none">{under}</g>
      {points.map((p, i) => {
        const t = tone(i);
        return (
          <g
            key={i}
            onPointerDown={(event) => {
              if (!onChange) return;
              event.stopPropagation();
              (event.currentTarget.ownerSVGElement ?? event.currentTarget).setPointerCapture?.(event.pointerId);
              setDragging(i);
            }}
            style={{ cursor: onChange ? 'grab' : 'default' }}
          >
            {/* A larger, invisible circle makes the point easier to grab. */}
            <circle cx={sx(p.x)} cy={sy(p.y)} r={DOT + 9} fill="transparent" />
            <circle cx={sx(p.x)} cy={sy(p.y)} r={DOT} fill={dotFill[t]} stroke={t === 'idle' ? 'var(--ink-2)' : 'var(--surface)'} strokeWidth={2} style={{ transition: 'fill 0.2s' }} />
            <text x={sx(p.x) + 11} y={sy(p.y) - 11} fontFamily="var(--font-mono)" fontSize={15} fontWeight={700} fill="var(--ink)" pointerEvents="none">
              {names(i)}
            </text>
          </g>
        );
      })}
      <g pointerEvents="none">{over}</g>
    </svg>
  );
}
