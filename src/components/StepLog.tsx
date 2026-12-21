// Every step of a simulation written out as a sentence, in a list that opens on request.
//
// It is the text version of the picture: someone who cannot see the animation, or who has turned motion off,
// can read what happened at each step and jump straight to any of them.

import { useState } from 'react';
import type { Trace } from '../engine/trace';
import type { Player } from '../hooks/usePlayer';
import { cx } from './ui';

export function StepLog({ trace, player }: { trace: Trace<unknown, unknown, unknown>; player: Player }) {
  // The list can be hundreds of lines long, so it is only built while it is open.
  const [open, setOpen] = useState(false);
  const count = trace.steps.length;

  return (
    <details className="rounded-lg border border-line" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="cursor-pointer rounded-lg px-4 py-2.5 text-sm font-semibold text-ink-2 hover:text-ink pointer-coarse:py-3">
        All {count} steps as text
      </summary>
      {open && (
        <div className="border-t border-line p-2">
          <ol className="scroll-thin m-0 max-h-80 list-none overflow-y-auto p-0">
            {trace.steps.map((step) => {
              const now = step.index === player.step;
              return (
                <li key={step.index}>
                  <button
                    type="button"
                    aria-current={now ? 'step' : undefined}
                    onClick={() => player.goTo(step.index)}
                    className={cx(
                      'flex w-full gap-3 rounded-md border-l-4 px-3 py-1.5 text-left text-sm leading-relaxed transition-colors duration-(--duration-fast) hover:bg-sunken pointer-coarse:min-h-11 pointer-coarse:py-2.5',
                      // The current step has a bar and bold text, so it does not depend on colour alone.
                      now ? 'border-accent bg-accent-soft font-semibold text-ink' : 'border-transparent text-ink-2',
                    )}
                  >
                    <span className={cx('w-8 shrink-0 text-right font-mono tabular-nums', now ? 'text-ink-2' : 'text-muted')}>
                      {step.index}
                    </span>
                    <span className="min-w-0">
                      {now && <span className="sr-only">Current step. </span>}
                      {step.a11y}
                    </span>
                  </button>
                </li>
              );
            })}
          </ol>
          <p className="m-0 mt-2 border-t border-line px-3 pt-2 text-sm text-ink-2">
            <span className="font-semibold text-ink">Result. </span>
            {trace.result.summary}
          </p>
        </div>
      )}
    </details>
  );
}
