// The skip list page: head and every node drawn as a tower of pointer cells,
// one per level, with the value at the foot. Each level's pointers run right
// to the next tower tall enough to have that level. The walk's path is lit
// cell by cell. The steps come from logic/skipList.ts.

import { Counter, CounterRow, cx } from '../../components/ui';
import { Stage } from '../../structures/parts';
import { defineStructure } from '../../structures/types';
import { pseudocode, sources } from './code/skipList';
import { SKIP_LEVELS, emptySkip, levelValues, runSkipList, type SkipRef, type SkipState, type Tower } from './logic/skipList';
import { Arrow, SvgBox, SvgTag, WideBox, boxFill } from './parts';

// Sizes in the picture's own units.
const LABEL_W = 70; // room for "level 3" on the left
const PITCH = 66;
const BOX_W = 44;
const BOX_H = 30;
const ROW = 44;
const TOP = 12;
const VALUE_Y = TOP + SKIP_LEVELS * ROW;
const VALUE_H = 34;
const HEIGHT = VALUE_Y + VALUE_H + 36;
/** The picture always has room for at least this many nodes, so it keeps one size from the empty list onwards. */
const MIN_COLUMNS = 8;
/** How far the picture may shrink before it scrolls instead: its smallest text is still about 11 pixels then. */
const SHRINK = 0.72;
/** The left edge of column i: 0 is head, 1 the smallest value ... */
const colX = (i: number) => LABEL_W + i * PITCH;
/** The top of the cells on a level. Level 0 is at the bottom. */
const levelY = (level: number) => TOP + (SKIP_LEVELS - 1 - level) * ROW;

function SkipView({ state }: { state: SkipState }) {
  const columns = Math.max(MIN_COLUMNS, state.columns, state.towers.length);
  const width = colX(columns + 1) + 12;
  const column = new Map<SkipRef, number>([['head', 0], ...state.towers.map((tower, i) => [tower.id, i + 1] as [SkipRef, number])]);
  const trail = new Set(state.trail.map((spot) => `${spot.at}:${spot.level}`));
  const linked = new Map(state.links.map((link) => [`${link.from}:${link.level}`, link]));
  const curAt = state.cur?.at;

  const label = `Skip list. ${Array.from({ length: SKIP_LEVELS }, (_, i) => SKIP_LEVELS - 1 - i)
    .map((level) => `Level ${level}: ${levelValues(state, level).join(', ') || 'empty'}`)
    .join('. ')}.`;

  /** One pointer cell: a dot when it is set, a slash when it is null, empty while it is not set yet. */
  const cell = (ref: SkipRef, i: number, level: number, tower?: Tower) => {
    const x = colX(i);
    const y = levelY(level);
    const here = state.cur && state.cur.at === ref && state.cur.level === level;
    const link = linked.get(`${ref}:${level}`);
    // A node being added or taken out is coloured all the way up.
    const whole = tower && (tower.state === 'new' || tower.state === 'removed') ? tower.state : undefined;
    return (
      <g key={`cell-${ref}-${level}`}>
        <rect
          x={x}
          y={y}
          width={BOX_W}
          height={BOX_H}
          rx={3}
          fill={whole ? boxFill[whole] : here ? 'var(--compare)' : 'var(--surface)'}
          opacity={whole === 'removed' ? 0.7 : 1}
          stroke={trail.has(`${ref}:${level}`) && !here ? 'var(--compare)' : 'var(--line-strong)'}
          strokeWidth={trail.has(`${ref}:${level}`) && !here ? 2.5 : 1.5}
          strokeDasharray={whole === 'removed' ? '4 3' : undefined}
          style={{ transition: 'fill 0.2s, stroke 0.2s' }}
        />
        {link && link.to === null && <line x1={x + 8} y1={y + BOX_H - 6} x2={x + BOX_W - 8} y2={y + 6} stroke="var(--muted)" strokeWidth={1.5} />}
        {link && link.to !== null && (
          <circle cx={x + BOX_W / 2} cy={y + BOX_H / 2} r={3.5} fill={here || whole ? 'var(--on-signal)' : 'var(--ink-2)'} />
        )}
      </g>
    );
  };

  return (
    <Stage caption="Each column is a node, as tall as its coin flips made it. Every level is its own sorted list: the higher the level, the fewer nodes it stops at. A slash is a null pointer.">
      <div className="flex flex-col gap-5">
        <WideBox width={width} min={width * SHRINK} grow={1.3}>
          <svg viewBox={`0 0 ${width} ${HEIGHT}`} className="block w-full" role="img" aria-label={label}>
            {Array.from({ length: SKIP_LEVELS }, (_, level) => (
              <text key={`label-${level}`} x={8} y={levelY(level) + BOX_H / 2} dominantBaseline="central" fontSize={15} fill="var(--muted)">
                level {level}
              </text>
            ))}

            {state.towers.length === 0 && (
              <text x={(colX(1) + width) / 2} y={levelY(1) + BOX_H / 2} textAnchor="middle" dominantBaseline="central" fontSize={15} fill="var(--muted)">
                The list is empty: every pointer of head is null.
              </text>
            )}

            {/* head: a full-height tower with no value. */}
            {Array.from({ length: SKIP_LEVELS }, (_, level) => cell('head', 0, level))}
            <SvgBox x={colX(0)} y={VALUE_Y} width={BOX_W} height={VALUE_H} dashed hollow fontSize={15}>
              head
            </SvgBox>

            {state.towers.map((tower, i) => (
              <g key={`tower-${tower.id}`}>
                {Array.from({ length: tower.height }, (_, level) => cell(tower.id, i + 1, level, tower))}
                <SvgBox x={colX(i + 1)} y={VALUE_Y} width={BOX_W} height={VALUE_H} state={tower.state} fontSize={18}>
                  {tower.value}
                </SvgBox>
              </g>
            ))}

            {/*
              The pointers go on top. One that passes a cell on its level (it
              still skips a node being added, or now skips one being taken out)
              is bent over that cell, so it is seen to jump over it.
            */}
            {state.links.map((link) => {
              if (link.to === null) return null;
              const y = levelY(link.level) + BOX_H / 2;
              const fromCol = column.get(link.from)!;
              const toCol = column.get(link.to)!;
              const from = [colX(fromCol) + BOX_W / 2 + 4, y] as const;
              const to = [colX(toCol), y] as const;
              const jumps = state.towers.some((tower, i) => i + 1 > fromCol && i + 1 < toCol && tower.height > link.level);
              return (
                <Arrow
                  key={`link-${link.from}-${link.level}`}
                  from={from}
                  to={to}
                  via={jumps ? [(from[0] + to[0]) / 2, y - 40] : undefined}
                  tone={link.tone}
                  dashed={link.tone === 'removed'}
                />
              );
            })}

            {curAt !== undefined && (
              <SvgTag x={colX(column.get(curAt)!) + BOX_W / 2} y={VALUE_Y + VALUE_H + 18} size={15}>
                node
              </SvgTag>
            )}
          </svg>
        </WideBox>

        <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-end">
          <div className="min-w-0">
            <p className="m-0 mb-2 text-sm text-ink-2">Coin flips for this insert</p>
            {state.flips && state.flips.length > 0 ? (
              <ol className="m-0 flex list-none flex-wrap gap-1.5 p-0">
                {state.flips.map((heads, i) => (
                  <li
                    key={i}
                    className={cx(
                      'rounded-md border px-2.5 py-1 font-mono text-sm text-ink transition-colors duration-200',
                      heads ? 'border-done bg-done/20' : 'border-line-strong bg-raised',
                    )}
                  >
                    {heads ? 'heads' : 'tails'}
                  </li>
                ))}
              </ol>
            ) : (
              <p className="m-0 text-sm text-muted">Only insert flips the coin: each heads gives the new node one more level.</p>
            )}
          </div>
          <CounterRow>
            {/* Only the nodes linked in on level 0 count: one being built or taken out is drawn but is not in the list. */}
            <Counter label="Values" value={levelValues(state, 0).length} />
            <Counter label="Pointers looked at" value={state.checks} />
          </CounterRow>
        </div>
      </div>
    </Stage>
  );
}

export const skipList = defineStructure<SkipState>({
  id: 'skip-list',
  name: 'Skip list',
  summary:
    'A sorted linked list with express lanes: extra pointers that jump over many nodes at once. Coin flips decide the lanes, and search takes about log n steps.',
  stats: [
    { label: 'Search', value: 'O(log n) expected' },
    { label: 'Insert', value: 'O(log n) expected' },
    { label: 'Delete', value: 'O(log n) expected' },
    { label: 'Levels here', value: String(SKIP_LEVELS) },
    { label: 'Invented', value: 'Pugh, 1989' },
  ],
  howItWorks: [
    'The bottom level, level 0, is an ordinary sorted linked list holding every value.',
    'Each level above is an express lane: a sorted list of only some of the nodes. A node on level 2 is also on levels 1 and 0, so each node is drawn as a tower.',
    'A search starts at the top of head. On each level it moves right while the next value is smaller than the one it wants, then drops down a level. On level 0, the next node either holds the value or the value is not there.',
    'An insert first walks the same way and remembers where it dropped on each level, the path. It then flips a coin: each heads makes the new node one level taller. On every level it reaches, the node is spliced in just after the path node.',
    'About half the nodes reach level 1, a quarter level 2, and so on. So each level skips about two nodes of the one below, and a search looks at about 2 pointers per level: O(log n) steps on average, much like a balanced tree but with simpler code.',
    'A delete walks the same way and makes each path node point past the node on every level it had.',
    'The coin on this page is a fixed sequence of made-up random numbers, so the same operations always build the same towers.',
  ],
  pseudocode,
  sources,
  operations: [
    { name: 'insert', takesValue: true },
    { name: 'search', takesValue: true },
    { name: 'delete', takesValue: true },
  ],
  // With this page's coin, these eight inserts build towers of every height, 1 to 4, spread along the list.
  defaultOps: 'insert 10, insert 38, insert 4, insert 17, insert 31, insert 25, insert 46, insert 28, search 31',
  presets: [
    { label: 'Four levels, one search', ops: 'insert 10, insert 38, insert 4, insert 17, insert 31, insert 25, insert 46, insert 28, search 31' },
    { label: 'Build, search, delete', ops: 'insert 12, insert 5, insert 20, insert 9, insert 16, search 16, delete 12' },
    {
      label: 'Ten values, two searches',
      ops: 'insert 44, insert 7, insert 81, insert 23, insert 60, insert 15, insert 92, insert 38, insert 3, insert 70, search 70, search 50',
    },
    { label: 'Value not there', ops: 'insert 40, insert 10, insert 30, insert 20, search 25, delete 25' },
    { label: 'Insert twice', ops: 'insert 8, insert 3, insert 8, delete 8, delete 8' },
  ],
  empty: emptySkip,
  run: runSkipList,
  View: SkipView,
});

