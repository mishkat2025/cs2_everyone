// A highlight that glides from one item to the next, where a background on each item could only jump.
//
// How to use it:
//   1. Give the box that holds the items the classes "relative isolate".
//   2. Put <GlideBand watch={step} /> inside that box, as its child (as="li" when the box is a list).
//   3. Mark the current item with data-now (and take its own highlight classes off).
//
//   <ol className="relative isolate ...">
//     <GlideBand as="li" watch={step} className="rounded-md border border-compare bg-compare/20" />
//     {items.map((item, i) => <li key={i} data-now={i === current ? '' : undefined}>...</li>)}
//   </ol>
//
// The band lies exactly over the marked item's border box, so give it the same corner radius and border the
// item's own highlight had. It sits behind the items; pass `over` if the items have a solid background of
// their own that would hide it. With no marked item there is no band.
//
// It moves with CSS translate, so it honours the visitor's motion choice like every other transition
// (index.css): full glides, reduced and off jump straight there.

import type React from 'react';
import { useLayoutEffect, useRef, useState } from 'react';
import { cx } from './ui';

type Box = { left: number; top: number; width: number; height: number; glide: boolean };

export function GlideBand({
  watch,
  className = 'bg-compare/20',
  over,
  name = '',
  column,
  as: Tag = 'span',
}: {
  /** Whatever changes when the current item changes: usually the step. The band is measured again then. */
  watch: unknown;
  /** How the band looks. Written out in full so Tailwind can see the class names. */
  className?: string;
  /** Lay the band over the items, not behind them. */
  over?: boolean;
  /** When one box holds two bands, name them: this one follows data-now="name". */
  name?: string;
  /**
   * For a whole column of a table: a CSS selector for the table inside the box. The band then takes its place
   * and width from the marked cell, and its top and height from the table.
   */
  column?: string;
  /** Inside a list (ol or ul) the band has to be a list item to be valid HTML: pass "li". */
  as?: 'span' | 'li';
}) {
  const band = useRef<HTMLElement>(null);
  const [box, setBox] = useState<Box>();
  const placed = useRef(false);

  useLayoutEffect(() => {
    const frame = band.current?.parentElement;
    if (!frame) return;
    const target = frame.querySelector<HTMLElement>(`[data-now="${name}"]`);

    // glide: move there smoothly. Only from one item to the next: a first appearance or a resize just places it.
    const place = (glide: boolean) => {
      let next: Box | undefined;
      if (target) {
        const outer = frame.getBoundingClientRect();
        const inner = target.getBoundingClientRect();
        const tall = (column && frame.querySelector(column)?.getBoundingClientRect()) || inner;
        next = {
          // Measured from the frame's padding edge, where an absolutely placed child starts, in the frame's own
          // scrolled content, so the band stays on its item when the frame is scrolled.
          left: inner.left - outer.left - frame.clientLeft + frame.scrollLeft,
          top: tall.top - outer.top - frame.clientTop + frame.scrollTop,
          width: inner.width,
          height: tall.height,
          glide,
        };
      }
      placed.current = !!next;
      // Keep the band as it is when nothing moved (the resize watcher also reports once when it starts).
      setBox((old) =>
        old && next && near(old.left, next.left) && near(old.top, next.top) && near(old.width, next.width) && near(old.height, next.height) ? old : next,
      );
    };
    place(placed.current);

    // Items change size with the page, so measure again when the frame or the item is resized.
    if (typeof ResizeObserver !== 'function') return;
    const watcher = new ResizeObserver(() => place(false));
    watcher.observe(frame);
    if (target) watcher.observe(target);
    return () => watcher.disconnect();
  }, [watch, name, column]);

  return (
    <Tag
      ref={band as React.Ref<HTMLLIElement & HTMLSpanElement>}
      aria-hidden="true"
      role="presentation"
      className={cx(
        'pointer-events-none absolute top-0 left-0 box-border ease-(--ease-standard)',
        over ? 'z-10' : '-z-10',
        box?.glide && 'transition-[translate] duration-(--step-transition,var(--duration-base))',
        !box && 'opacity-0',
        className,
      )}
      style={box && { width: box.width, height: box.height, translate: `${box.left}px ${box.top}px` }}
    />
  );
}

/** Whether two measurements are the same, give or take the rounding a browser does. */
const near = (a: number, b: number) => Math.abs(a - b) < 0.25;
