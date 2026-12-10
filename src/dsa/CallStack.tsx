// The call stack of a recursive algorithm. Every call that has started but not
// yet returned is a frame. The newest call is on top: it is the one running,
// and the ones under it are waiting for it to finish.

import { AnimatePresence, motion } from 'motion/react';
import { Panel, cx } from '../components/ui';

export function CallStack({ frames }: { frames: string[] }) {
  return (
    <Panel title="Call stack" hint={`depth ${frames.length}`}>
      {frames.length === 0 ? (
        <p className="m-0 py-1 text-sm text-muted">Empty: no call is running.</p>
      ) : (
        // Newest call first, so the top of the stack is at the top of the picture.
        <ol className="m-0 flex list-none flex-col gap-1.5 p-0">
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
                    'flex min-h-11 items-center gap-3 rounded-lg border px-3 py-2 font-mono text-base',
                    running ? 'border-accent bg-accent-soft font-semibold text-ink' : 'border-line bg-surface text-ink-2',
                  )}
                >
                  {/* How deep this call is: 1 is the first call, made by the page. */}
                  <span className="w-5 shrink-0 text-right text-sm font-normal text-muted tabular-nums">{depth + 1}</span>
                  <span className="min-w-0 flex-1 wrap-anywhere">{frame}</span>
                  <span className="shrink-0 font-sans text-sm font-medium text-muted">{running ? 'running' : 'waiting'}</span>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ol>
      )}
    </Panel>
  );
}
