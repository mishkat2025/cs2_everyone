// The list of topics down the left edge. Each entry is a plain link to
// "#topic-id": the App component listens for the address changing and shows
// that topic. On small screens the list slides in over the page instead.

import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { duration, ease, getMotionPreference } from '../motion';
import { areas, sectionsFor, topics, type Area, type Topic } from '../topics';
import { CloseIcon } from './Icons';
import { Logo } from './Logo';
import { Button, cx, inputClass } from './ui';

export function Sidebar({
  topic,
  area,
  open,
  onClose,
}: {
  /** The topic being shown, if any. */
  topic?: Topic;
  /** The area being shown. On the home page there is none, and every area is listed. */
  area?: Area;
  /** Small screens only: whether the list has been slid in. */
  open: boolean;
  onClose: () => void;
}) {
  const [filter, setFilter] = useState('');
  const current = useRef<HTMLAnchorElement>(null);

  // Keep the current topic in view when the list is long.
  useEffect(() => {
    current.current?.scrollIntoView({ block: 'nearest' });
  }, [topic]);

  // When the visitor moves from one topic to another, a marker slides from the old entry to the new one, so
  // the eye is led to where they are now. The new entry is already filled; the marker only shows the move.
  const list = useRef<HTMLDivElement>(null);
  const marker = useRef<HTMLSpanElement>(null);
  const lastId = useRef(topic?.id);
  useLayoutEffect(() => {
    const from = lastId.current;
    lastId.current = topic?.id;
    const box = list.current;
    const bar = marker.current;
    const to = current.current;
    if (!box || !bar || !to || !from || from === topic?.id) return;
    if (getMotionPreference() !== 'full' || typeof bar.animate !== 'function') return;
    // The old entry may be gone (another area, or filtered out). Then there is nothing to slide from.
    const old = [...box.querySelectorAll('a')].find((link) => link.getAttribute('href') === '#' + from);
    if (!old) return;
    const frame = box.getBoundingClientRect();
    const start = old.getBoundingClientRect();
    const end = to.getBoundingClientRect();
    bar.style.left = end.left - frame.left + 'px';
    bar.style.width = end.width + 'px';
    bar.style.height = end.height + 'px';
    bar.animate(
      [
        { opacity: 1, transform: 'translateY(' + (start.top - frame.top) + 'px)' },
        { opacity: 1, transform: 'translateY(' + (end.top - frame.top) + 'px)' },
      ],
      { duration: duration.base, easing: 'cubic-bezier(' + ease.standard.join(', ') + ')' },
    );
  }, [topic?.id]);

  const wanted = filter.trim().toLowerCase();
  const matches = (item: Topic) =>
    !wanted || `${item.name} ${item.group} ${item.keywords ?? ''}`.toLowerCase().includes(wanted);
  const shownAreas = area ? [area] : areas;

  return (
    <>
      {/* The dimmed page behind the list on small screens. Clicking it closes the list. */}
      {open && <div className="backdrop-in fixed inset-0 z-30 bg-black/50 lg:hidden" onClick={onClose} aria-hidden="true" />}

      <aside
        className={cx(
          'fixed inset-y-0 left-0 z-40 flex w-[18.5rem] max-w-[88vw] flex-col border-r border-line bg-surface transition-transform duration-(--duration-base) ease-(--ease-standard)',
          'lg:sticky lg:top-0 lg:z-10 lg:h-screen lg:max-w-none lg:translate-x-0',
          open ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="flex items-center justify-between gap-2 px-5 pt-5 pb-4">
          <Logo />
          <span className="lg:hidden">
            <Button onClick={onClose} label="Close the list of topics">
              <CloseIcon />
            </Button>
          </span>
        </div>

        <div className="px-5 pb-3">
          <input
            type="search"
            value={filter}
            onChange={(event) => setFilter(event.target.value)}
            placeholder={area ? `Filter ${area.name.toLowerCase()}` : 'Filter all topics'}
            aria-label="Filter the topics"
            className={cx(inputClass, 'w-full font-sans')}
          />
        </div>

        <nav aria-label="Topics" className="scroll-thin min-h-0 flex-1 overflow-y-auto px-3 pb-8">
          <div ref={list} className="relative">
            {/* The sliding marker. Invisible except while it is moving. */}
            <span ref={marker} aria-hidden="true" className="pointer-events-none absolute top-0 rounded-md bg-accent opacity-0" />
            {shownAreas.map((shown) => {
              const sections = sectionsFor(shown.id)
                .map((section) => ({ ...section, items: section.items.filter(matches) }))
                .filter((section) => section.items.length > 0);
              if (sections.length === 0) return null;
              return (
                <div key={shown.id} data-area={shown.id}>
                  {!area && (
                    <a
                      href={`#${shown.id}`}
                      className="mt-4 flex items-center gap-2 px-2 py-1.5 text-base font-extrabold tracking-tight text-ink no-underline hover:underline"
                    >
                      <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-area" />
                      {shown.name}
                    </a>
                  )}
                  {sections.map((section) => (
                    <div key={section.title} className="mt-4 first:mt-1">
                      <h2 className="m-0 px-2 pb-1 text-sm font-semibold text-muted">{section.title}</h2>
                      <ul className="m-0 list-none p-0">
                        {section.items.map((item) => {
                          const here = item.id === topic?.id;
                          return (
                            <li key={item.id}>
                              <a
                                ref={here ? current : undefined}
                                href={`#${item.id}`}
                                aria-current={here ? 'page' : undefined}
                                className={cx(
                                  'relative block rounded-md px-2 py-1.5 text-[0.95rem] leading-snug no-underline transition-colors duration-(--duration-fast) ease-(--ease-standard)',
                                  // The current page is filled with the accent colour.
                                  here ? 'bg-accent font-semibold text-on-accent' : 'text-ink-2 hover:bg-raised hover:text-ink',
                                )}
                              >
                                {item.name}
                              </a>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ))}
                </div>
              );
            })}
            {wanted && !topics.some((item) => (!area || item.area === area.id) && matches(item)) && (
              <p className="m-0 px-2 py-3 text-sm text-muted">No topic matches “{filter.trim()}”.</p>
            )}
          </div>
        </nav>
      </aside>
    </>
  );
}
