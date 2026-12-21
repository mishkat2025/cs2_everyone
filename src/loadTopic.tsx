// Loads a topic's page when it is opened. The site starts with only the list of topics (src/catalog.ts);
// the code for a page is fetched the first time a topic from its pack is shown, and kept after that.

import { useEffect, useState } from 'react';
import type { CatalogEntry } from './catalog';
import { Button } from './components/ui';
import type { PackTopic } from './topic';

type PackModule = { topics: PackTopic[] };

// Vite turns each of these into its own file that is fetched on demand.
const found = import.meta.glob<PackModule>(['./packs/*/index.tsx', './originals/*.tsx']);
const loaders = new Map(Object.entries(found).map(([path, load]) => [path.replace('./', '').replace(/(\/index)?\.tsx$/, ''), load]));

/** Fetches in progress or finished, by source. A failed fetch is forgotten, so it can be tried again. */
const fetching = new Map<string, Promise<PackTopic[]>>();
/** The sources that have arrived, so a page from one of them can be drawn at once. */
const ready = new Map<string, PackTopic[]>();

/** Every topic of one source file, for example "packs/web". */
export function loadSource(source: string): Promise<PackTopic[]> {
  let pending = fetching.get(source);
  if (!pending) {
    const load = loaders.get(source);
    pending = load
      ? load().then((module) => {
          ready.set(source, module.topics);
          return module.topics;
        })
      : Promise.reject(new Error(`No topic file called "${source}".`));
    fetching.set(source, pending);
    pending.catch(() => fetching.delete(source));
  }
  return pending;
}

/** The sources that exist, for the test that checks the catalog against them. */
export const sourceNames = [...loaders.keys()];

function pick(topics: PackTopic[], entry: Pick<CatalogEntry, 'id' | 'source'>): PackTopic {
  const page = topics.find((topic) => topic.id === entry.id);
  if (!page) throw new Error(`"${entry.source}" has no topic called "${entry.id}". Run "npm run catalog".`);
  return page;
}

/** One topic with its page, fetched if it has not been yet. */
export const loadTopic = (entry: Pick<CatalogEntry, 'id' | 'source'>): Promise<PackTopic> =>
  loadSource(entry.source).then((topics) => pick(topics, entry));

/** Starts fetching a topic's page before it is opened, for example when its link is pointed at. */
export function prefetchTopic(entry: Pick<CatalogEntry, 'source'>) {
  loadSource(entry.source).catch(() => {
    // Nothing to do: opening the page will try again and show the problem if it is still there.
  });
}

/**
 * Quietly fetches every remaining topic file, one at a time, once the page has settled. After that the whole
 * site keeps working if the connection drops. It never competes with the page being looked at: it waits a
 * few seconds, then fetches only while the browser is idle. Visitors who turned on their browser's
 * data-saver are left alone. Returns a function that stops it.
 */
export function fetchTheRestQuietly(startAfter = 3000): () => void {
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  const whenIdle = (work: () => void) =>
    typeof window.requestIdleCallback === 'function' ? window.requestIdleCallback(work, { timeout: 4000 }) : setTimeout(work, 200);

  const next = () => {
    if (stopped || connection?.saveData) return;
    const source = sourceNames.find((name) => !ready.has(name));
    if (!source) return; // everything has arrived
    loadSource(source).then(
      () => whenIdle(next),
      () => {
        // Probably offline. Try again when the connection is back, or in a minute.
        timer = setTimeout(next, 60000);
      },
    );
  };
  const retry = () => {
    clearTimeout(timer);
    whenIdle(next);
  };

  timer = setTimeout(() => whenIdle(next), startAfter);
  window.addEventListener('online', retry);
  return () => {
    stopped = true;
    clearTimeout(timer);
    window.removeEventListener('online', retry);
  };
}

/** Draws a topic's page, fetching it first if needed. */
export function TopicView({ topic }: { topic: CatalogEntry }) {
  const [topics, setTopics] = useState(() => ready.get(topic.source));
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (ready.has(topic.source)) {
      setTopics(ready.get(topic.source));
      return;
    }
    let current = true;
    setFailed(false);
    loadSource(topic.source).then(
      (loaded) => current && setTopics(loaded),
      () => current && setFailed(true),
    );
    return () => {
      current = false;
    };
  }, [topic.source, attempt]);

  if (topics) return pick(topics, topic).render();

  if (failed) {
    return (
      <div role="alert" className="max-w-[68ch] rounded-2xl border border-danger bg-danger-soft p-6">
        <h1 className="m-0 text-2xl font-extrabold tracking-tight text-ink">{topic.name} did not load</h1>
        <p className="mt-2 mb-4 text-base leading-relaxed text-ink-2">
          The page could not be fetched. Check your connection, then {attempt === 0 ? 'try again' : 'reload the site'}.
        </p>
        {/* A second failure usually means the site was updated while this tab was open: only a reload finds the new files. */}
        <Button primary onClick={() => (attempt === 0 ? setAttempt(1) : window.location.reload())}>
          {attempt === 0 ? 'Try again' : 'Reload the site'}
        </Button>
      </div>
    );
  }

  // A screen tall, so the links under the page start out of view and do not jump when the page arrives.
  return (
    <div role="status" className="min-h-screen">
      <h1 className="mt-3 mb-0 text-4xl leading-[1.05] font-extrabold tracking-tight text-ink sm:text-5xl">{topic.name}</h1>
      <p className="mt-4 mb-0 max-w-[68ch] text-lg leading-relaxed text-ink-2">{topic.summary}</p>
      <p className="mt-6 mb-0 text-base text-muted">Loading the simulation…</p>
    </div>
  );
}
