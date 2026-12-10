// Drawing pieces shared by the hashing pages: a key in a box, the column of
// buckets with their chains, the sum that picks a bucket, and a meter for the
// load factor.

import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { cx } from '../../components/ui';
import type { CellState } from '../../structures/types';

// Written out in full so Tailwind can see the class names. The same look as ValueBox in structures/parts.tsx.
export const boxTone: Record<CellState, string> = {
  idle: 'border-line-strong bg-raised text-ink',
  active: 'border-compare bg-compare/20 text-ink',
  new: 'border-done bg-done/20 text-ink',
  found: 'border-done bg-done text-on-signal',
  removed: 'border-swap border-dashed bg-danger-soft text-ink-2',
};

/** A key (a number or a short word) in a box. */
export function KeyBox({ children, state = 'idle', className }: { children: ReactNode; state?: CellState; className?: string }) {
  return (
    <span
      className={cx(
        'flex h-11 min-w-11 items-center justify-center rounded-lg border px-2 font-mono text-base font-semibold whitespace-nowrap tabular-nums transition-colors duration-200',
        boxTone[state],
        className,
      )}
    >
      {children}
    </span>
  );
}

/** A short arrow from a dot: the link from a bucket or node to the next node. */
function Link() {
  return (
    <svg width="30" height="14" viewBox="0 0 30 14" className="shrink-0" fill="none" stroke="var(--ink-2)" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M0 7H27" />
      <path d="M22 2.5l5 4.5l-5 4.5" />
    </svg>
  );
}

export interface BucketNode {
  id: number;
  text: string;
  state: CellState;
}

/** One bucket: its number, its cell in the array, and the chain hanging off it. */
function BucketRow({ index, chain, active }: { index: number; chain: BucketNode[]; active: boolean }) {
  const live = chain.filter((node) => node.state !== 'removed');
  return (
    <div className="flex min-h-12 items-center">
      <span className="w-7 shrink-0 pr-2 text-right font-mono text-sm text-muted tabular-nums">{index}</span>
      {/* The bucket's cell in the array. It holds a link to the first node, or nothing ("/"). */}
      <span
        className={cx(
          'flex h-11 w-10 shrink-0 items-center justify-center rounded-md border transition-colors duration-200',
          active ? 'border-compare bg-compare/20' : 'border-line-strong bg-surface',
        )}
      >
        {chain.length === 0 ? <span className="font-mono text-base text-muted">/</span> : <span className="h-2.5 w-2.5 rounded-sm bg-ink-2" />}
      </span>
      {chain.length > 0 && <Link />}
      {chain.map((node, i) => {
        // The last node that is still in the chain links to nothing.
        const last = node.state !== 'removed' && live[live.length - 1]?.id === node.id;
        return (
          <motion.span key={node.id} layout transition={{ type: 'spring', stiffness: 380, damping: 32 }} className="flex shrink-0 items-center">
            <span className="flex">
              <KeyBox state={node.state} className="rounded-r-none">
                {node.text}
              </KeyBox>
              <span
                className={cx(
                  'flex h-11 w-6 items-center justify-center rounded-r-lg border border-l-0 bg-surface',
                  node.state === 'removed' ? 'border-dashed border-swap' : 'border-line-strong',
                )}
              >
                {last ? <span className="font-mono text-sm text-muted">/</span> : <span className="h-2 w-2 rounded-sm bg-ink-2" />}
              </span>
            </span>
            {i < chain.length - 1 && <Link />}
          </motion.span>
        );
      })}
    </div>
  );
}

/**
 * The buckets as a column of array cells, each with its chain of nodes to the
 * right. A long table is split into two columns when there is room.
 */
export function Buckets({ buckets, active, label }: { buckets: BucketNode[][]; active?: number; label: string }) {
  const split = buckets.length > 12 ? Math.ceil(buckets.length / 2) : buckets.length;
  const columns = split < buckets.length ? [buckets.slice(0, split), buckets.slice(split)] : [buckets];
  return (
    <div className="@container" role="img" aria-label={label}>
      <div className={cx('grid gap-x-8 gap-y-1.5', columns.length > 1 && '@3xl:grid-cols-2')}>
        {columns.map((column, c) => (
          <div key={c} className="scroll-thin flex min-w-0 flex-col gap-1.5 overflow-x-auto pb-1">
            {column.map((chain, i) => {
              const index = c * split + i;
              return <BucketRow key={index} index={index} chain={chain} active={index === active} />;
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

/** The sum that picks the bucket, written large: "27 mod 5 = 2", with the division under it. */
export function HashSum({ sum, detail, idle, title = 'Which bucket' }: { sum?: ReactNode; detail?: ReactNode; idle: string; title?: string }) {
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface px-4 py-3">
      <span className="block text-sm text-muted">{title}</span>
      {sum ? (
        <>
          <span className="mt-0.5 block font-mono text-2xl font-semibold text-ink">{sum}</span>
          {detail && <span className="mt-1 block font-mono text-sm text-ink-2">{detail}</span>}
        </>
      ) : (
        <span className="mt-1 block text-base text-ink-2">{idle}</span>
      )}
    </div>
  );
}

/**
 * The load factor as a bar, with a tick where the table grows (or where it
 * starts to slow down). The bar turns pink-red once the load factor passes it.
 */
export function LoadMeter({ count, size, limit, limitLabel, scale = 2 }: { count: number; size: number; limit: number; limitLabel: string; scale?: number }) {
  const load = count / size;
  const over = load > limit;
  return (
    <div className="min-w-0 rounded-lg border border-line bg-surface px-4 py-3">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3">
        <span className="text-sm text-muted">Load factor = keys ÷ slots</span>
        <span className="font-mono text-sm text-ink-2">
          {count} ÷ {size}
        </span>
      </div>
      <span className="mt-0.5 block font-mono text-2xl font-semibold text-ink tabular-nums">
        {load.toFixed(2)}
        {over && <span className="ml-2 font-sans text-sm font-medium text-ink-2">above {limit}</span>}
      </span>
      <div className="relative mt-2 h-3 rounded-sm border border-line-strong bg-sunken">
        <div
          className={cx('h-full rounded-sm transition-[width] duration-300', over ? 'bg-danger' : 'bg-plain')}
          style={{ width: `${Math.min(1, load / scale) * 100}%` }}
        />
        <div className="absolute -top-1 -bottom-1 w-0.5 bg-ink" style={{ left: `${(limit / scale) * 100}%` }} />
      </div>
      <span className="mt-1.5 block text-sm text-muted">{limitLabel}</span>
    </div>
  );
}

/** A pointer name inside an SVG picture, drawn like Tag: a small accent box with the name in it. Centred on x. */
export function SvgTag({ x, y, children }: { x: number; y: number; children: string }) {
  const width = children.length * 8.4 + 12;
  return (
    <g>
      <rect x={x - width / 2} y={y} width={width} height={20} rx={3} fill="var(--accent)" />
      <text x={x} y={y + 10} textAnchor="middle" dominantBaseline="central" fontFamily="var(--font-mono)" fontSize={13} fontWeight={600} fill="var(--on-accent)">
        {children}
      </text>
    </g>
  );
}
