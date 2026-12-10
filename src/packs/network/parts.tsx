// Drawing pieces shared by the network pages: a sequence diagram (lanes with
// arrows between them), a network picture (boxes joined by wires, with the
// message of the current step drawn on its wire), log lines, the strip of
// phases and a few labelled controls.

import { useEffect, useRef, type ReactNode } from 'react';
import { Field, Segmented, cx, inputClass } from '../../components/ui';
import type { Message, Sender } from './wire';

const HEAD = 62;
const ROW = 38;
const HEAD_WIDTH = 176;
/** Space above the first arrow and below the last one. */
const TOP = 14;
const BOTTOM = 10;

const stroke: Record<Sender, string> = {
  client: 'var(--plain)',
  server: 'var(--cipher)',
  attacker: 'var(--danger)',
};

/**
 * Lanes side by side with time running down the page. Each message is an
 * arrow from one lane to another; the newest one sits on a yellow band.
 * Messages after `shown` are not drawn yet, but their rows are kept free so
 * the picture does not change height while it plays.
 *
 * The lane names are drawn apart from the arrows. With `bodyHeight` the
 * arrows sit in a box of that height that scrolls by itself to keep the
 * newest arrow in view, while the lane names stay on top.
 */
export function SequenceDiagram({
  lanes,
  messages,
  shown,
  label,
  minRows = 1,
  width = 760,
  minWidth = 'min-w-[660px]',
  bodyHeight,
}: {
  lanes: { label: string; sub?: string }[];
  messages: Message[];
  /** How many messages have been sent so far. */
  shown: number;
  /** Read by screen readers in place of the picture. */
  label: string;
  /** Keeps room for at least this many arrows, so short exchanges do not make the picture jump. */
  minRows?: number;
  /** Width of the picture in its own units. Lanes further apart leave more room for long labels. */
  width?: number;
  /** A full Tailwind class. Below this width the picture scrolls sideways instead of shrinking. */
  minWidth?: string;
  /** A full Tailwind max-height class, for example "max-h-[32rem]", for long exchanges. */
  bodyHeight?: string;
}) {
  const height = TOP + Math.max(messages.length, minRows) * ROW + BOTTOM;
  const laneX = (lane: number) => HEAD_WIDTH / 2 + 8 + (lane * (width - HEAD_WIDTH - 16)) / Math.max(lanes.length - 1, 1);

  // Keep the newest arrow in the middle of the box. Only the box scrolls, never the page.
  const body = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const box = body.current;
    if (!box || !bodyHeight || box.scrollHeight <= box.clientHeight) return;
    const middle = shown === 0 ? 0 : (TOP + (shown - 0.5) * ROW) / height;
    box.scrollTop = Math.max(0, middle * box.scrollHeight - box.clientHeight / 2);
  }, [shown, height, bodyHeight]);

  return (
    <div className="scroll-thin overflow-x-auto">
      <div className={minWidth}>
        {/* With a scrolling body, both parts reserve the same scrollbar gutter so the lanes line up. */}
        <div className={cx(bodyHeight && 'scroll-thin overflow-hidden [scrollbar-gutter:stable]')}>
          <svg viewBox={`0 0 ${width} ${HEAD}`} className="block w-full" role="img" aria-label={`Lanes, left to right: ${lanes.map((lane) => lane.label).join(', ')}`}>
            {lanes.map((lane, i) => (
              <g key={lane.label}>
                <line x1={laneX(i)} y1={HEAD - 8} x2={laneX(i)} y2={HEAD} stroke="var(--line-strong)" strokeWidth={1.5} strokeDasharray="2 5" />
                <rect x={laneX(i) - HEAD_WIDTH / 2} y={6} width={HEAD_WIDTH} height={HEAD - 14} rx={4} fill="var(--raised)" stroke="var(--line-strong)" />
                <text x={laneX(i)} y={lane.sub ? 26 : 34} textAnchor="middle" fontFamily="var(--font-sans)" fontSize={14} fontWeight={700} fill="var(--ink)">
                  {lane.label}
                </text>
                {lane.sub && (
                  <text x={laneX(i)} y={43} textAnchor="middle" fontFamily="var(--font-mono)" fontSize={12} fill="var(--muted)">
                    {lane.sub}
                  </text>
                )}
              </g>
            ))}
          </svg>
        </div>
        <div ref={body} className={cx(bodyHeight && 'scroll-thin overflow-y-auto [scrollbar-gutter:stable]', bodyHeight)}>
          <ArrowRows lanes={lanes.length} laneX={laneX} width={width} height={height} messages={messages} shown={shown} label={label} />
        </div>
      </div>
    </div>
  );
}

/** The arrows of a sequence diagram, one row per message. */
function ArrowRows({
  lanes,
  laneX,
  width,
  height,
  messages,
  shown,
  label,
}: {
  lanes: number;
  laneX: (lane: number) => number;
  width: number;
  height: number;
  messages: Message[];
  shown: number;
  label: string;
}) {
  return (
    <svg viewBox={`0 0 ${width} ${height}`} className="block w-full" role="img" aria-label={label}>
      {Array.from({ length: lanes }, (_, i) => (
        <line key={i} x1={laneX(i)} y1={0} x2={laneX(i)} y2={height - 6} stroke="var(--line-strong)" strokeWidth={1.5} strokeDasharray="2 5" />
      ))}

      {messages.slice(0, shown).map((message, i) => {
        const y = TOP + i * ROW + 26;
        const x1 = laneX(message.from);
        const far = laneX(message.to);
        const direction = far >= x1 ? 1 : -1;
        // A lost message stops part of the way across.
        const x2 = message.lost ? x1 + (far - x1) * message.lost.reach : far - direction * 3;
        const colour = stroke[message.sender];
        const current = i === shown - 1;
        return (
          <g key={i}>
            {current && <rect x={0} y={y - 27} width={width} height={ROW} fill="var(--compare)" opacity={0.2} />}
            <line x1={x1} y1={y} x2={x2 - direction * 8} y2={y} stroke={colour} strokeWidth={current ? 3 : 2} />
            {message.lost ? (
              <g stroke="var(--danger)" strokeWidth={2.5} strokeLinecap="round">
                <line x1={x2 - 6} y1={y - 6} x2={x2 + 6} y2={y + 6} />
                <line x1={x2 - 6} y1={y + 6} x2={x2 + 6} y2={y - 6} />
              </g>
            ) : (
              <path d={`M${x2},${y} l${-direction * 11},-6 v12 z`} fill={colour} />
            )}
            <text
              x={(x1 + x2) / 2}
              y={y - 8}
              textAnchor="middle"
              fontFamily="var(--font-mono)"
              fontSize={13}
              fontWeight={current ? 700 : 500}
              fill="var(--ink)"
              stroke="var(--sunken)"
              strokeWidth={4}
              paintOrder="stroke"
            >
              {message.label}
            </text>
            {message.lost && (
              <text
                x={x2 + direction * 12}
                y={y + 4}
                textAnchor={direction > 0 ? 'start' : 'end'}
                fontFamily="var(--font-sans)"
                fontSize={12}
                fill="var(--ink-2)"
                stroke="var(--sunken)"
                strokeWidth={4}
                paintOrder="stroke"
              >
                {message.lost.why}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}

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
      {help && <span className="mt-1.5 block max-w-[44ch] text-sm text-muted">{help}</span>}
    </div>
  );
}

/** A choice between two or three named options, with its name above. */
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
      <Segmented label={label} options={options} current={current} onChange={onChange} />
      {help && <span className="mt-1.5 block max-w-[44ch] text-sm text-muted">{help}</span>}
    </div>
  );
}

/** The small word on a box that says what state it is in, so colour is never the only clue. */
export function Mark({ tone, children }: { tone: 'now' | 'good' | 'bad' | 'quiet' | 'violet'; children: ReactNode }) {
  return (
    <span
      className={cx(
        'rounded-sm px-1.5 font-mono text-xs leading-5 font-semibold whitespace-nowrap',
        tone === 'now' && 'bg-compare text-on-signal',
        tone === 'good' && 'bg-done text-on-signal',
        tone === 'bad' && 'bg-danger text-on-signal',
        tone === 'quiet' && 'border border-line-strong text-ink-2',
        tone === 'violet' && 'bg-violet text-on-signal',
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

/**
 * A labelled box for a whole number, built from the kit's Field. Unlike the
 * kit's NumberField it has no coloured square, because these numbers are not
 * plaintext, ciphertext or a key. The value stays text so it can be empty
 * while the visitor types.
 */
export function NumberBox({
  label,
  help,
  value,
  onChange,
  min,
  max,
}: {
  label: string;
  help?: string;
  value: string;
  onChange: (value: string) => void;
  min?: number;
  max?: number;
}) {
  return (
    <Field label={label} help={help} className="max-w-[36ch]">
      <input
        type="number"
        value={value}
        min={min}
        max={max}
        onChange={(event) => onChange(event.target.value)}
        className={cx(inputClass, 'w-32')}
      />
    </Field>
  );
}

/* ---------- The strip of phases ---------- */

/** The parts a run is made of, side by side. The one being played is marked. */
export function PhaseStrip<T extends string>({
  phases,
  current,
  reached,
}: {
  phases: { id: T; label: string }[];
  current?: T;
  /** The phases this run contains. The others are greyed out. */
  reached: T[];
}) {
  return (
    <ol className="m-0 grid list-none gap-2 p-0 sm:grid-cols-2 lg:grid-flow-col lg:auto-cols-fr lg:grid-cols-none">
      {phases.map((phase) => {
        const now = current === phase.id;
        const inRun = reached.includes(phase.id);
        return (
          <li
            key={phase.id}
            aria-current={now ? 'step' : undefined}
            className={cx(
              'rounded-lg border px-3 py-2 text-sm font-semibold transition-colors duration-200',
              now ? 'border-compare bg-accent-soft text-ink' : 'border-line bg-sunken text-ink-2',
              !inRun && 'opacity-50',
            )}
          >
            {phase.label}
            {!inRun && <span className="font-normal"> (not in this run)</span>}
          </li>
        );
      })}
    </ol>
  );
}

/* ---------- Log lines ---------- */

export interface LogLine {
  text: string;
  /** bad = an alarm or a refusal, good = something let through, quiet = a plain record. */
  tone?: 'bad' | 'good' | 'quiet';
}

const logBorder = { bad: 'border-danger', good: 'border-done', quiet: 'border-line-strong' };

/** What a program wrote to its log so far. The lines added by the current step are outlined. */
export function LogList({ lines, fresh = 0, empty }: { lines: LogLine[]; fresh?: number; empty: string }) {
  if (lines.length === 0) return <p className="m-0 py-1 text-sm text-muted">{empty}</p>;
  return (
    <ol className="scroll-thin m-0 flex max-h-56 list-none flex-col gap-1 overflow-y-auto p-0">
      {lines.map((line, i) => (
        <li
          key={i}
          className={cx(
            'rounded-sm border-l-4 bg-raised px-2 py-1 font-mono text-sm break-words text-ink transition-colors duration-200',
            logBorder[line.tone ?? 'quiet'],
            i >= lines.length - fresh && 'outline-2 -outline-offset-2 outline-compare',
          )}
        >
          {line.text}
        </li>
      ))}
    </ol>
  );
}

/* ---------- The network picture ---------- */

export type RowState = 'empty' | 'idle' | 'now' | 'good' | 'bad';
export type FlowState = 'now' | 'good' | 'bad';

/** One line of a table drawn inside a box: an ARP entry, a cache entry. */
export interface NetRow {
  left: string;
  right?: string;
  state: RowState;
  /** A word at the end of the row, for example "static" or "forged". */
  tag?: string;
}

/** A machine in the picture. Sizes are in the units of the picture's viewBox. */
export interface NetBox {
  id: string;
  x: number;
  y: number;
  w: number;
  h: number;
  title: string;
  /** Lines of data under the title: addresses. */
  lines?: string[];
  /** The colour of the strip down the left side: whose machine this is. */
  tone?: 'plain' | 'cipher' | 'danger' | 'key' | 'quiet';
  rowsTitle?: string;
  rows?: NetRow[];
  /** A word in the top right corner, for example "inspecting". */
  mark?: { text: string; tone: FlowState };
}

/** A message travelling along a wire in the current step. */
export interface NetFlow {
  from: string;
  to: string;
  state: FlowState;
  label?: string;
  /** The message is stopped just before it arrives, and ends in a cross. */
  blocked?: boolean;
}

const stripFill = {
  plain: 'var(--plain)',
  cipher: 'var(--cipher)',
  danger: 'var(--danger)',
  key: 'var(--key)',
  quiet: 'var(--line-strong)',
};
const flowStroke: Record<FlowState, string> = { now: 'var(--compare)', good: 'var(--done)', bad: 'var(--danger)' };
const rowStroke: Record<RowState, string> = {
  empty: 'var(--line-strong)',
  idle: 'var(--line-strong)',
  now: 'var(--compare)',
  good: 'var(--done)',
  bad: 'var(--danger)',
};

const ROW_HEIGHT = 30;

/** Where the line from the middle of a box towards a point crosses the box's edge. */
function edgePoint(box: NetBox, towardsX: number, towardsY: number): [number, number] {
  const cx = box.x + box.w / 2;
  const cy = box.y + box.h / 2;
  const dx = towardsX - cx;
  const dy = towardsY - cy;
  if (dx === 0 && dy === 0) return [cx, cy];
  const scale = Math.min(dx === 0 ? Infinity : box.w / 2 / Math.abs(dx), dy === 0 ? Infinity : box.h / 2 / Math.abs(dy));
  return [cx + dx * scale, cy + dy * scale];
}

/** The two ends of the wire between two boxes. */
function wireEnds(a: NetBox, b: NetBox): [number, number, number, number] {
  const [x1, y1] = edgePoint(a, b.x + b.w / 2, b.y + b.h / 2);
  const [x2, y2] = edgePoint(b, a.x + a.w / 2, a.y + a.h / 2);
  return [x1, y1, x2, y2];
}

/**
 * Boxes joined by wires. The messages of the current step are drawn as thick
 * arrows beside their wires, a little to one side, so that a message going
 * each way along the same wire shows as two arrows.
 */
export function NetDiagram({
  width,
  height,
  boxes,
  wires,
  flows,
  label,
  minWidth = 'min-w-[840px]',
}: {
  width: number;
  height: number;
  boxes: NetBox[];
  wires: [from: string, to: string][];
  flows: NetFlow[];
  /** Read by screen readers in place of the picture. */
  label: string;
  /** A full Tailwind class. Below this width the picture scrolls sideways instead of shrinking. */
  minWidth?: string;
}) {
  const byId = new Map(boxes.map((box) => [box.id, box]));

  return (
    <div className="scroll-thin overflow-x-auto">
      <svg viewBox={`0 0 ${width} ${height}`} className={cx('block w-full', minWidth)} role="img" aria-label={label}>
        {wires.map(([from, to]) => {
          const [x1, y1, x2, y2] = wireEnds(byId.get(from)!, byId.get(to)!);
          return <line key={`${from}-${to}`} x1={x1} y1={y1} x2={x2} y2={y2} stroke="var(--line-strong)" strokeWidth={2} />;
        })}

        {boxes.map((box) => {
          const rowsTop = box.y + 34 + (box.lines?.length ?? 0) * 21 + (box.rowsTitle ? 24 : 6);
          return (
            <g key={box.id}>
              <rect x={box.x} y={box.y} width={box.w} height={box.h} rx={5} fill="var(--raised)" stroke="var(--line-strong)" strokeWidth={1.5} />
              <rect x={box.x} y={box.y} width={7} height={box.h} rx={2} fill={stripFill[box.tone ?? 'quiet']} />
              <text x={box.x + 20} y={box.y + 26} fontFamily="var(--font-sans)" fontSize={17} fontWeight={700} fill="var(--ink)">
                {box.title}
              </text>
              {box.mark && (
                <g>
                  <rect
                    x={box.x + box.w - 12 - box.mark.text.length * 8.2 - 12}
                    y={box.y + 9}
                    width={box.mark.text.length * 8.2 + 12}
                    height={22}
                    rx={3}
                    fill={flowStroke[box.mark.tone]}
                  />
                  <text
                    x={box.x + box.w - 18 - (box.mark.text.length * 8.2) / 2}
                    y={box.y + 25}
                    textAnchor="middle"
                    fontFamily="var(--font-mono)"
                    fontSize={14}
                    fontWeight={700}
                    fill="var(--on-signal)"
                  >
                    {box.mark.text}
                  </text>
                </g>
              )}
              {box.lines?.map((line, i) => (
                <text key={i} x={box.x + 20} y={box.y + 49 + i * 21} fontFamily="var(--font-mono)" fontSize={15} fill="var(--ink-2)">
                  {line}
                </text>
              ))}
              {box.rowsTitle && (
                <text x={box.x + 20} y={rowsTop - 8} fontFamily="var(--font-sans)" fontSize={15} fontWeight={600} fill="var(--muted)">
                  {box.rowsTitle}
                </text>
              )}
              {box.rows?.map((row, i) => {
                const y = rowsTop + i * (ROW_HEIGHT + 4);
                const lit = row.state === 'now' || row.state === 'good' || row.state === 'bad';
                return (
                  <g key={i}>
                    <rect
                      x={box.x + 16}
                      y={y}
                      width={box.w - 28}
                      height={ROW_HEIGHT}
                      rx={3}
                      fill={lit ? rowStroke[row.state] : 'var(--sunken)'}
                      fillOpacity={lit ? 0.22 : 1}
                      stroke={rowStroke[row.state]}
                      strokeWidth={lit ? 2 : 1}
                      strokeDasharray={row.state === 'empty' ? '4 4' : undefined}
                      style={{ transition: 'fill 0.2s, stroke 0.2s' }}
                    />
                    <text
                      x={box.x + 26}
                      y={y + 20}
                      fontFamily="var(--font-mono)"
                      fontSize={15}
                      fontWeight={600}
                      fill={row.state === 'empty' ? 'var(--muted)' : 'var(--ink)'}
                    >
                      {row.left}
                      {row.right && <tspan dx={12}>{row.right}</tspan>}
                    </text>
                    {row.tag && (
                      <text x={box.x + box.w - 20} y={y + 20} textAnchor="end" fontFamily="var(--font-sans)" fontSize={14} fontWeight={600} fill="var(--ink-2)">
                        {row.tag}
                      </text>
                    )}
                  </g>
                );
              })}
            </g>
          );
        })}

        {flows.map((flow, i) => {
          const [ax, ay, bx, by] = wireEnds(byId.get(flow.from)!, byId.get(flow.to)!);
          const length = Math.hypot(bx - ax, by - ay) || 1;
          const ux = (bx - ax) / length;
          const uy = (by - ay) / length;
          // Step to the left of the direction of travel, so the two directions do not overlap.
          const ox = uy * 9;
          const oy = -ux * 9;
          const reach = flow.blocked ? length - 26 : length - 2;
          const x1 = ax + ox;
          const y1 = ay + oy;
          const x2 = ax + ux * reach + ox;
          const y2 = ay + uy * reach + oy;
          const colour = flowStroke[flow.state];
          const angle = (Math.atan2(uy, ux) * 180) / Math.PI;
          // Text sits on the far side of the arrow from the wire. Vertical wires get it beside them.
          const vertical = Math.abs(ux) < 0.3;
          const lx = (x1 + x2) / 2 + (vertical ? ox * 2.2 : ox * 1.4);
          const ly = (y1 + y2) / 2 + (vertical ? 5 : oy * 1.4 + (oy > 0 ? 12 : -2));
          return (
            <g key={i}>
              <line x1={x1} y1={y1} x2={x2 - ux * 10} y2={y2 - uy * 10} stroke={colour} strokeWidth={5} strokeLinecap="round" />
              {flow.blocked ? (
                <g stroke="var(--danger)" strokeWidth={4} strokeLinecap="round">
                  <line x1={x2 - 8} y1={y2 - 8} x2={x2 + 8} y2={y2 + 8} />
                  <line x1={x2 - 8} y1={y2 + 8} x2={x2 + 8} y2={y2 - 8} />
                </g>
              ) : (
                <path d="M0,0 l-15,-8 v16 z" fill={colour} transform={`translate(${x2} ${y2}) rotate(${angle})`} />
              )}
              {flow.label && (
                <text
                  x={lx}
                  y={ly}
                  textAnchor={vertical ? (ox > 0 ? 'start' : 'end') : 'middle'}
                  fontFamily="var(--font-mono)"
                  fontSize={15}
                  fontWeight={700}
                  fill="var(--ink)"
                  stroke="var(--sunken)"
                  strokeWidth={5}
                  paintOrder="stroke"
                >
                  {flow.label}
                </text>
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
}
