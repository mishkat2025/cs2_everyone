// The flood fill page: a picture of coloured squares, a paint bucket, and the
// to-do list that decides the order the paint spreads in. A second card
// shows the queue order and the stack order side by side.

import { useMemo, useState } from 'react';
import {
  Card,
  Counter,
  CounterRow,
  ErrorNote,
  HowItWorks,
  PageHeader,
  Panel,
  PresetButton,
  Segmented,
  SelectField,
  StepNote,
  Swatch,
  cx,
} from '../../components/ui';
import { StepLog } from '../../components/StepLog';
import { CodePanel } from '../../dsa/CodePanel';
import { usePlayer, usePlayerKeys } from '../../hooks/usePlayer';
import { Tag } from '../../structures/parts';
import { cellName } from './grid';
import { GridBoard } from './GridBoard';
import { type FloodStep, type Order, PAINTS, type Picture, floodPseudocode, parsePicture, pictureAt, runFlood } from './floodFill';
import { floodSources } from './floodFillCode';
import { ControlGroup, Empty, PresetRow, StepCard } from './parts';
import { floodTrace } from './trace';

export const FLOOD_SUMMARY =
  'The paint-bucket tool: repaint one square and every square of the same colour joined to it. A to-do list of squares decides the order, as a queue or a stack.';

// Written out in full so Tailwind can see the class names.
const PAINT_CLASS = ['bg-raised', 'bg-plain', 'bg-cipher', 'bg-violet', 'bg-cyan'];
const PAINT_TEXT = ['text-ink', 'text-on-signal', 'text-on-signal', 'text-on-signal', 'text-on-signal'];

const PRESETS: { label: string; picture: string; start: [number, number]; paint: number; hint: string }[] = [
  {
    label: 'Rooms',
    picture:
      'bbbbbbbbbbbbbbbb/b......b.......b/b......b.......b/b..............b/b......b.......b/bbbbbbbbbbbb.bbb/b......b.......b/b......b.......b/b......b.......b/bbbbbbbbbbbbbbbb',
    start: [1, 1],
    paint: 2,
    hint: 'The paint flows through the doorways but never reaches the closed room at the bottom left.',
  },
  {
    label: 'Diagonal lines',
    picture: '....o...../.....o..../o.....o.../.o.....o../..o.....o./...o.....o/....o...../.....o....',
    start: [0, 9],
    paint: 4,
    hint: 'With 4 neighbours the lines hold the paint in. Switch to 8 and it slips between the corners.',
  },
  {
    label: 'Open canvas',
    picture: '............/............/............/............/............/............/............/............',
    start: [3, 5],
    paint: 3,
    hint: 'Nothing in the way, so the order is easy to see: rings with a queue, long runs with a stack.',
  },
  {
    label: 'Ring',
    picture: '............/...bbbbbb.../..b......b../.b........b./.b........b./..b......b../...bbbbbb.../............',
    start: [3, 5],
    paint: 2,
    hint: 'The ring has gaps only at its corners: closed for 4 neighbours, open for 8.',
  },
];

type Mode = 'pour' | 'draw';
const NO_STEPS: FloodStep[] = [];

export function FloodFillPage() {
  const first = PRESETS[0];
  const [picture, setPicture] = useState<Picture>(() => parsePicture(first.picture)!);
  const [start, setStart] = useState(() => first.start[0] * parsePicture(first.picture)!.cols + first.start[1]);
  const [paint, setPaint] = useState(first.paint);
  const [order, setOrder] = useState<Order>('queue');
  const [diagonal, setDiagonal] = useState(false);
  const [mode, setMode] = useState<Mode>('pour');
  const [hint, setHint] = useState(first.hint);

  const trace = useMemo(() => runFlood(picture, start, paint, order, diagonal), [picture, start, paint, order, diagonal]);
  const steps = trace.error ? NO_STEPS : trace.steps;
  const player = usePlayer(steps.length, steps);
  usePlayerKeys(player);
  const current = player.step > 0 ? steps[player.step - 1] : undefined;
  const log = useMemo(
    () => (trace.error ? undefined : floodTrace({ cols: picture.cols, rows: picture.rows, start, paint, order, diagonal }, trace)),
    [trace, picture, start, paint, order, diagonal],
  );
  const image = useMemo(() => pictureAt(picture, steps, player.step, paint), [picture, steps, player.step, paint]);
  const { cols, rows } = picture;
  const list = order === 'queue' ? 'queue' : 'stack';
  const todo = current?.todo ?? [];
  const place = new Map(todo.map((cell, i) => [cell, i + 1]));
  const justPainted = new Set(current?.painted ?? []);

  const choose = (p: (typeof PRESETS)[number]) => {
    const pic = parsePicture(p.picture)!;
    setPicture(pic);
    setStart(p.start[0] * pic.cols + p.start[1]);
    setPaint(p.paint);
    setHint(p.hint);
    setMode('pour');
  };

  const onPaint = (cell: number, isFirst: boolean) => {
    if (mode === 'pour') {
      if (isFirst) setStart(cell);
      return;
    }
    setPicture((prev) => {
      if (prev.pixels[cell] === paint) return prev;
      const pixels = prev.pixels.slice();
      pixels[cell] = paint;
      return { ...prev, pixels };
    });
  };

  const cellClass = (cell: number) =>
    cx(
      PAINT_CLASS[image[cell]],
      cell === current?.current
        ? 'outline-4 -outline-offset-4 outline-compare'
        : justPainted.has(cell) && player.step > 0 && 'outline-2 -outline-offset-2 outline-swap',
    );

  const cellContent = (cell: number) => {
    const n = place.get(cell);
    if (cell === start && player.step === 0) {
      return (
        <span className="@container absolute inset-0 flex items-center justify-center">
          <span className="@min-[3rem]:hidden">
            <Tag>S</Tag>
          </span>
          <span className="hidden @min-[3rem]:inline">
            <Tag>start</Tag>
          </span>
        </span>
      );
    }
    if (n === undefined) return null;
    return (
      <span className={cx('absolute inset-0 flex items-center justify-center font-mono text-xs font-bold sm:text-sm', PAINT_TEXT[image[cell]])}>{n}</span>
    );
  };

  const oldName = PAINTS[picture.pixels[start] ?? 0]?.name ?? 'blank';
  const label = `A picture of ${cols} by ${rows} coloured squares. The paint goes in at ${cellName(start, cols)}, which is ${oldName}, and turns ${
    PAINTS[paint].name
  }. ${current ? `${current.count} squares painted, ${todo.length} waiting in the ${list}.` : 'Nothing painted yet.'}`;

  return (
    <>
      <PageHeader
        tags={['Algorithms', 'Grids and mazes']}
        title="Flood fill"
        aka="Paint bucket, seed fill"
        summary={FLOOD_SUMMARY}
        stats={[
          { label: 'Time', value: 'O(n)' },
          { label: 'Best case, nothing to paint', value: 'O(1)' },
          { label: 'Extra space, n squares', value: 'O(n)' },
          { label: 'Each square', value: 'Added once' },
          { label: 'To-do list', value: 'Queue or stack' },
          { label: 'Neighbours', value: '4 or 8' },
        ]}
      />

      <Card title="Picture and paint">
        <div className="flex flex-wrap items-start gap-x-8 gap-y-5">
          <ControlGroup label="Clicking the picture">
            <Segmented
              label="What clicking the picture does"
              current={mode}
              onChange={setMode}
              options={[
                { id: 'pour', label: 'Pours the paint' },
                { id: 'draw', label: 'Draws squares' },
              ]}
            />
          </ControlGroup>
          <div className="flex items-end gap-2">
            <SelectField
              label="Paint colour"
              value={String(paint)}
              onChange={(value) => setPaint(Number(value))}
              options={PAINTS.map((p) => ({ id: String(p.id), label: p.name[0].toUpperCase() + p.name.slice(1) }))}
            />
            <span aria-hidden="true" className={cx('mb-0.5 h-9 w-9 rounded-md border border-line-strong', PAINT_CLASS[paint])} />
          </div>
          <ControlGroup label="To-do list">
            <Segmented
              label="To-do list"
              current={order}
              onChange={setOrder}
              options={[
                { id: 'queue', label: 'Queue' },
                { id: 'stack', label: 'Stack' },
              ]}
            />
          </ControlGroup>
          <ControlGroup label="Neighbours">
            <Segmented
              label="Neighbours"
              current={diagonal ? '8' : '4'}
              onChange={(value) => setDiagonal(value === '8')}
              options={[
                { id: '4', label: '4 sides' },
                { id: '8', label: '8 with corners' },
              ]}
            />
          </ControlGroup>
        </div>
        <div className="mt-5">
          <PresetRow label="Try a picture">
            {PRESETS.map((p) => (
              <PresetButton key={p.label} onClick={() => choose(p)}>
                {p.label}
              </PresetButton>
            ))}
          </PresetRow>
          <p className="m-0 mt-2 max-w-[72ch] text-sm text-muted">{hint}</p>
        </div>
        <p className="m-0 mt-4 max-w-[72ch] text-sm text-ink-2">
          {mode === 'pour'
            ? 'Click a square of the picture to pour the paint there.'
            : `Click or drag on the picture to draw ${PAINTS[paint].name} squares, then switch back to pouring.`}
        </p>
        {trace.error && <ErrorNote>{trace.error}</ErrorNote>}
      </Card>

      <StepCard
        player={player}
        ready={!trace.error}
        region="Flood fill, step by step"
        legend={
          <>
            {PAINTS.map((p) => (
              <Swatch key={p.id} className={cx('border border-line-strong', PAINT_CLASS[p.id])}>
                {p.name[0].toUpperCase() + p.name.slice(1)}
              </Swatch>
            ))}
            <Swatch className="border-2 border-compare">Taken out now</Swatch>
            <Swatch className="border-2 border-swap">Just painted</Swatch>
            <Swatch className="border border-line-strong bg-raised">Number: place in the {list}, 1 comes out next</Swatch>
          </>
        }
        code={<CodePanel sources={floodSources} pseudocode={floodPseudocode} line={current ? current.line : -1} />}
      >
        <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_17rem]">
          <GridBoard cols={cols} rows={rows} label={label} cellClass={cellClass} cellContent={cellContent} onPaint={onPaint} maxCell={60} />
          <Panel title={order === 'queue' ? 'Queue' : 'Stack'} hint={order === 'queue' ? 'out at the front' : 'out at the top'}>
            {todo.length === 0 ? (
              <Empty>{current ? 'Empty' : 'Nothing in it yet'}</Empty>
            ) : (
              <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {todo.map((cell, i) => (
                  <li
                    key={cell}
                    className={cx(
                      'flex items-center gap-1.5 rounded-md border px-1.5 py-0.5 font-mono text-sm text-ink tabular-nums',
                      justPainted.has(cell) ? 'border-swap bg-raised' : 'border-line-strong bg-raised',
                    )}
                  >
                    {cellName(cell, cols)}
                    {i === 0 && <Tag>next</Tag>}
                  </li>
                ))}
              </ol>
            )}
          </Panel>
        </div>
        <StepNote>
          {current
            ? current.note
            : picture.pixels[start] === paint
              ? `${cellName(start, cols)} is already ${oldName}, so pouring ${oldName} there changes nothing. Step forward to see the check that stops it, or pick another colour.`
              : `The paint goes in at ${cellName(start, cols)}, a ${oldName} square, and turns it ${PAINTS[paint].name}. Press play, or step forward, to watch it spread to every ${oldName} square joined to it.`}
        </StepNote>
        {log && <StepLog trace={log} player={player} />}
        <CounterRow>
          <Counter label="Squares painted" value={current?.count ?? 0} />
          <Counter label={`In the ${list}`} value={todo.length} />
          <Counter label="Squares in the picture" value={cols * rows} />
        </CounterRow>
      </StepCard>

      <OrderCard picture={picture} start={start} paint={paint} diagonal={diagonal} />

      <HowItWorks
        steps={[
          'Remember the colour of the square clicked: that is the old colour. If it is already the new colour, stop, or the fill could never tell painted squares from unpainted ones.',
          'Paint the clicked square and put it in a to-do list.',
          'Take a square out of the list and look at its neighbours: the 4 squares beside it, or 8 if corners count. Each one still in the old colour is painted now and added to the list.',
          'Painting a square as it is added means it can never be added twice, so every square is handled once and the work grows only with the size of the area.',
          'When the list is empty, the whole joined area is painted. A queue (first in, first out) spreads in rings, like a ripple. A stack (last in, first out) runs off in one direction and fills in behind.',
          'Both orders paint exactly the same squares. Only the order changes, and with it how long the list grows.',
        ]}
      />
    </>
  );
}

/** The order in which a queue and a stack paint the same area, finished, side by side. */
function OrderCard({ picture, start, paint, diagonal }: { picture: Picture; start: number; paint: number; diagonal: boolean }) {
  const runs = useMemo(
    () =>
      (['queue', 'stack'] as const).map((order) => {
        const trace = runFlood(picture, start, paint, order, diagonal);
        const longest = Math.max(0, ...trace.steps.map((step) => step.todo.length));
        return { order, trace, longest };
      }),
    [picture, start, paint, diagonal],
  );
  if (runs.some((run) => run.trace.error)) return null;
  const nothing = runs[0].trace.paintOrder.every((n) => n === 0);
  return (
    <Card title="Queue against stack" subtitle="The same fill run both ways. Each number is when that square was painted: 1 first.">
      {nothing ? (
        <Empty>The square clicked is already {PAINTS[paint].name}, so neither order paints anything. Pick another colour or another square.</Empty>
      ) : (
        <div className="grid gap-5 lg:grid-cols-2">
          {runs.map(({ order, trace, longest }) => (
            <div key={order} className="min-w-0">
              <p className="m-0 mb-2 text-sm text-ink-2">
                <span className="font-semibold text-ink">{order === 'queue' ? 'Queue' : 'Stack'}</span>: the list was never longer than {longest}.
              </p>
              <GridBoard
                cols={picture.cols}
                rows={picture.rows}
                maxCell={40}
                minWidth={400}
                label={`Paint order with a ${order}.`}
                cellClass={(cell) => PAINT_CLASS[trace.result[cell]]}
                cellContent={(cell) =>
                  trace.paintOrder[cell] > 0 ? (
                    <span className={cx('absolute inset-0 flex items-center justify-center font-mono text-xs', PAINT_TEXT[trace.result[cell]])}>
                      {trace.paintOrder[cell]}
                    </span>
                  ) : null
                }
              />
            </div>
          ))}
        </div>
      )}
    </Card>
  );
}
