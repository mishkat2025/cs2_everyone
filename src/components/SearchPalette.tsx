// The search box that opens with Ctrl+K: type a few letters, pick a topic.

import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { areas, topics, type Topic } from '../topics';
import { SearchIcon } from './Icons';
import { cx } from './ui';

const MAX_RESULTS = 12;

/** How well a topic matches the words typed. Higher is better; 0 means it does not match. */
function score(topic: Topic, words: string[]): number {
  const name = topic.name.toLowerCase();
  const rest = `${topic.group} ${topic.keywords ?? ''} ${topic.summary}`.toLowerCase();
  let total = 0;
  for (const word of words) {
    if (name.startsWith(word)) total += 5;
    else if (name.includes(word)) total += 3;
    else if (rest.includes(word)) total += 1;
    else return 0;
  }
  return total;
}

export function SearchPalette({ onClose }: { onClose: () => void }) {
  const [text, setText] = useState('');
  const [picked, setPicked] = useState(0);
  const list = useRef<HTMLUListElement>(null);
  const listId = useId();

  // Give focus back to whatever had it (the search button, a link...) when the box closes. It is read while
  // rendering, before the text box takes focus.
  const [before] = useState(() => document.activeElement);
  useEffect(() => {
    return () => {
      if (before instanceof HTMLElement && before.isConnected) before.focus();
    };
  }, [before]);

  const results = useMemo(() => {
    const words = text.toLowerCase().split(/\s+/).filter(Boolean);
    if (words.length === 0) return topics.slice(0, MAX_RESULTS);
    return topics
      .map((topic) => ({ topic, points: score(topic, words) }))
      .filter((entry) => entry.points > 0)
      .sort((a, b) => b.points - a.points)
      .slice(0, MAX_RESULTS)
      .map((entry) => entry.topic);
  }, [text]);

  // Keep the picked row in view while moving with the arrow keys.
  useEffect(() => {
    list.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [picked]);

  const open = (topic: Topic | undefined) => {
    if (!topic) return;
    window.location.hash = topic.id;
    onClose();
  };

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === 'Escape') onClose();
    // The text box is the only thing to focus here; Tab must not wander to the page behind the box.
    else if (event.key === 'Tab') event.preventDefault();
    else if (event.key === 'ArrowDown') {
      event.preventDefault();
      setPicked((old) => Math.min(old + 1, results.length - 1));
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      setPicked((old) => Math.max(old - 1, 0));
    } else if (event.key === 'Enter') open(results[picked]);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/55 px-4 pt-[12vh]" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Find a topic"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={onKeyDown}
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-line-strong bg-surface shadow-2xl"
      >
        <label className="flex items-center gap-3 border-b border-line px-5 text-muted">
          <SearchIcon />
          <input
            autoFocus
            type="text"
            role="combobox"
            aria-expanded={results.length > 0}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={results.length > 0 ? `${listId}-${picked}` : undefined}
            value={text}
            onChange={(event) => {
              setText(event.target.value);
              setPicked(0);
            }}
            placeholder="Find a topic: try “AES”, “heap” or “injection”"
            spellCheck={false}
            autoComplete="off"
            className="h-14 min-w-0 flex-1 border-0 bg-transparent text-lg text-ink outline-none placeholder:text-muted"
          />
          <kbd className="rounded border border-line-strong px-1.5 font-mono text-xs">Esc</kbd>
        </label>

        {results.length === 0 ? (
          <p className="m-0 px-5 py-6 text-base text-ink-2">Nothing matches “{text.trim()}”. Try a shorter word.</p>
        ) : (
          <ul ref={list} id={listId} role="listbox" aria-label="Topics found" className="scroll-thin m-0 max-h-[55vh] list-none overflow-y-auto p-2">
            {results.map((topic, index) => (
              <li
                key={topic.id}
                id={`${listId}-${index}`}
                role="option"
                aria-selected={index === picked}
                data-area={topic.area}
                onMouseMove={() => setPicked(index)}
                onClick={() => open(topic)}
                className={cx('flex cursor-pointer items-baseline gap-3 rounded-lg px-3 py-2.5', index === picked && 'bg-raised')}
              >
                <span aria-hidden="true" className="h-3 w-3 shrink-0 translate-y-0.5 rounded-sm bg-area" />
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-ink">{topic.name}</span>
                  <span className="block truncate text-sm text-muted">{topic.summary}</span>
                </span>
                <span className="hidden shrink-0 text-sm text-muted sm:block">
                  {areas.find((area) => area.id === topic.area)!.name} / {topic.group}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
