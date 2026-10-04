// The call stack of a recursive algorithm. Every call that has started but not
// yet returned is a frame. The newest call is on top: it is the one running,
// and the ones under it are waiting for it to finish.

import { AnimatePresence, motion } from 'motion/react';
import { cx } from '../components/ui';

export function CallStack({ frames }: { frames: string[] }) {
  return (
    <div className="rounded-xl border border-line bg-sunken px-4 py-3">
      <div className="mb-2.5 flex items-center justify-between gap-2">
        <h3 className="m-0 text-[11px] font-semibold tracking-wider text-muted uppercase">Call stack</h3>
        <span className="font-mono text-xs text-muted tabular-nums">depth {frames.length}</span>
      </div>

      {frames.length === 0 ? (
        <p className="m-0 py-1 text-sm text-muted">Empty: no call is running.</p>
      ) : (
        // Newest call first, so the top of the stack is at the top of the picture.
        <ol className="m-0 flex list-none flex-col gap-1 p-0">
          <AnimatePresence initial={false}>
            {[...frames].reverse().map((frame, fromTop) => {
              const depth = frames.length - 1 - fromTop;
              const running = fromTop === 0;
              return (
                <motion.li
                  // The same call can appear again later, so the depth is part of the key.
                  key={`${depth}-${frame}`}
                  layout
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  transition={{ duration: 0.18 }}
                  className={cx(
                    'flex items-center justify-between gap-3 rounded-lg border px-3 py-1.5 font-mono text-sm',
                    running ? 'border-accent-ink bg-accent-soft font-semibold text-ink' : 'border-line bg-surface text-ink-2',
                  )}
                >
                  <span>{frame}</span>
                  <span className="font-sans text-[11px] font-medium text-muted">{running ? 'running' : 'waiting'}</span>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
      )}
    </div>
  );
}
