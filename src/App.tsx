// The frame around every page: the topic list on the left, the bar across the
// top, and the page itself. It reads the address bar (for example #vigenere
// or #quick-sort) to decide what to show.

import { useEffect, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { HomePage } from './components/HomePage';
import { ArrowLeftIcon, ArrowRightIcon, MenuIcon, MoonIcon, MotionIcon, SearchIcon, SunIcon } from './components/Icons';
import { Logo } from './components/Logo';
import { SearchPalette } from './components/SearchPalette';
import { Sidebar } from './components/Sidebar';
import { Button, cx } from './components/ui';
import { fetchTheRestQuietly, prefetchTopic, TopicView } from './loadTopic';
import { motionPreferences, setMotionPreference, useMotionPreference } from './motion';
import { areas, findArea, findTopic, neighbours, type Area, type Topic } from './topics';

/** What the address bar asks for: the home page, one area's overview, or one topic. */
type Route = { topic?: Topic; area?: Area };

function routeFromAddress(): Route {
  const id = decodeURIComponent(window.location.hash.slice(1));
  const topic = findTopic(id);
  if (topic) return { topic, area: findArea(topic.area) };
  return { area: findArea(id) };
}

export default function App() {
  // The animated pictures read the motion choice only when they are first drawn, so the page is drawn afresh
  // when the choice moves between full and less. The step and any typed input go back to the start.
  const pictures = useMotionPreference() === 'full' ? 'full' : 'less';
  const [route, setRoute] = useState(routeFromAddress);
  const [searching, setSearching] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { topic, area } = route;

  // Every link on the site only changes the address. Listening for that change
  // means the browser's back and forward buttons work too.
  useEffect(() => {
    const onAddressChange = () => {
      setRoute(routeFromAddress());
      setMenuOpen(false);
      setSearching(false);
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onAddressChange);
    return () => window.removeEventListener('hashchange', onAddressChange);
  }, []);

  // Ctrl+K (or Cmd+K on a Mac) opens the search from anywhere.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearching(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Once the first page has settled, the other topics are fetched in the background, so the site keeps
  // working without a connection (owner decision, 2026-12-15).
  useEffect(() => fetchTheRestQuietly(), []);

  // A topic's page is fetched when it is opened. Pointing at a link to it (or tabbing to it) starts the
  // fetch early, so the page is usually there by the time the link is followed.
  useEffect(() => {
    const onInterest = (event: Event) => {
      const link = event.target instanceof Element ? event.target.closest('a[href^="#"]') : null;
      const wanted = link && findTopic(link.getAttribute('href')!.slice(1)); // topic ids are plain words
      if (wanted) prefetchTopic(wanted);
    };
    document.addEventListener('pointerover', onInterest);
    document.addEventListener('focusin', onInterest);
    return () => {
      document.removeEventListener('pointerover', onInterest);
      document.removeEventListener('focusin', onInterest);
    };
  }, []);

  useEffect(() => {
    document.title = topic ? `${topic.name} · CS² for Everyone` : 'CS² for Everyone: computer science concept simulations';
  }, [topic]);

  return (
    // data-area gives the page its area colour (see --area in index.css).
    <div data-area={area?.id} className="min-h-screen lg:grid lg:grid-cols-[18.5rem_minmax(0,1fr)]">
      <Sidebar topic={topic} area={area} open={menuOpen} onClose={() => setMenuOpen(false)} />

      <div className="flex min-h-screen min-w-0 flex-col">
        <TopBar area={area} onSearch={() => setSearching(true)} onMenu={() => setMenuOpen(true)} />

        {/* key gives every page a fresh start, so no state leaks from one topic to the next. */}
        <main key={topic?.id ?? area?.id ?? 'home'} className="w-full max-w-[116rem] flex-1 space-y-6 px-4 py-8 sm:px-8 2xl:px-12">
          <ErrorBoundary>
            {topic ? (
              <>
                <TopicView key={pictures} topic={topic} />
                <NextAndPrevious topic={topic} />
              </>
            ) : (
              <HomePage area={area} />
            )}
          </ErrorBoundary>
        </main>

        <footer className="border-t border-line px-4 py-6 sm:px-8 2xl:px-12">
          <p className="m-0 max-w-[80ch] text-sm leading-relaxed text-muted">
            Everything here is for learning. The classical ciphers can all be broken, the modern algorithms are shown at
            toy sizes so the steps fit on a page, and the attacks run against pretend systems inside this page. None of
            it should protect real data.
          </p>
        </footer>
      </div>

      {searching && <SearchPalette onClose={() => setSearching(false)} />}
    </div>
  );
}

function TopBar({ area, onSearch, onMenu }: { area?: Area; onSearch: () => void; onMenu: () => void }) {
  const [dark, setDark] = useState(() => document.documentElement.dataset.theme !== 'light');

  const toggleTheme = () => {
    const next = dark ? 'light' : 'dark';
    document.documentElement.dataset.theme = next;
    try {
      localStorage.setItem('theme', next);
    } catch {
      // Storage can be blocked (private windows). The theme still changes for this visit.
    }
    setDark(!dark);
  };

  // One button steps through the three motion choices: full, reduced, off.
  const motion = useMotionPreference();
  const nextMotion = motionPreferences[(motionPreferences.indexOf(motion) + 1) % motionPreferences.length];
  const motionName = { full: 'Full', reduced: 'Reduced', off: 'Off' };

  // On a touch screen the top bar's buttons are at least 44 pixels, so a finger can hit them.
  const touch = 'pointer-coarse:h-11 pointer-coarse:min-w-11';
  return (
    <header className="sticky top-0 z-20 border-b border-line bg-header/90 backdrop-blur-md">
      <div className="flex items-center gap-3 px-4 pt-3 sm:px-8 lg:hidden">
        <Button className={touch} onClick={onMenu} label="Open the list of topics">
          <MenuIcon />
        </Button>
        <Logo />
      </div>

      <div className="flex items-stretch gap-4 px-4 sm:px-8 2xl:px-12">
        <nav aria-label="Areas" className="scroll-thin -mb-px flex min-w-0 flex-1 gap-x-7 overflow-x-auto">
          {areas.map((item) => (
            <a
              key={item.id}
              href={`#${item.id}`}
              aria-current={item.id === area?.id ? 'true' : undefined}
              className={cx(
                'flex shrink-0 items-center gap-2 border-b-[3px] py-4 text-base font-semibold whitespace-nowrap no-underline transition-colors duration-(--duration-fast) ease-(--ease-standard)',
                item.id === area?.id ? 'border-area text-ink' : 'border-transparent text-muted hover:text-ink',
              )}
            >
              <span aria-hidden="true" data-area={item.id} className="h-3 w-3 rounded-sm bg-area" />
              {item.name}
            </a>
          ))}
        </nav>

        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={onSearch}
            // On phones only the icon shows, so the name has to be given here.
            aria-label="Find a topic (Ctrl K)"
            className="flex h-9 items-center gap-2 rounded-lg border border-line-strong bg-surface px-3 pointer-coarse:h-11 pointer-coarse:min-w-11 text-sm text-muted transition-[color,border-color,scale] duration-(--duration-fast) ease-(--ease-standard) hover:border-muted hover:text-ink active:scale-[0.97] active:duration-(--duration-instant)"
          >
            <SearchIcon />
            <span className="hidden sm:inline">Find a topic</span>
            <kbd className="hidden rounded border border-line-strong px-1.5 font-mono text-xs text-muted md:inline">Ctrl K</kbd>
          </button>
          <Button
            className={touch}
            onClick={() => setMotionPreference(nextMotion)}
            label={`Motion: ${motionName[motion].toLowerCase()}. Switch to ${motionName[nextMotion].toLowerCase()}`}
          >
            <MotionIcon level={motion} />
            <span className="hidden 2xl:inline">Motion: {motionName[motion]}</span>
          </Button>
          <Button className={touch} onClick={toggleTheme} label={dark ? 'Switch to the light theme' : 'Switch to the dark theme'}>
            {dark ? <SunIcon /> : <MoonIcon />}
          </Button>
        </div>
      </div>
    </header>
  );
}

/** Links to the topics before and after this one, so a visitor can read an area from start to finish. */
function NextAndPrevious({ topic }: { topic: Topic }) {
  const { previous, next } = neighbours(topic);
  return (
    <nav aria-label="More topics" className="grid gap-3 pt-2 sm:grid-cols-2">
      {previous ? (
        <a
          href={`#${previous.id}`}
          className="group flex items-center gap-3 rounded-2xl border border-line px-5 py-4 text-ink no-underline transition-colors duration-(--duration-fast) ease-(--ease-standard) hover:border-line-strong hover:bg-surface focus-visible:border-line-strong focus-visible:bg-surface"
        >
          {/* The arrow leans the way the link goes. */}
          <span className="flex transition-transform duration-(--duration-fast) ease-(--ease-standard) group-hover:-translate-x-1 group-focus-visible:-translate-x-1">
            <ArrowLeftIcon />
          </span>
          <span>
            <span className="block text-sm text-muted">Previous</span>
            <span className="block text-base font-semibold">{previous.name}</span>
          </span>
        </a>
      ) : (
        <span />
      )}
      {next && (
        <a
          href={`#${next.id}`}
          className="group flex items-center justify-end gap-3 rounded-2xl border border-line px-5 py-4 text-right text-ink no-underline transition-colors duration-(--duration-fast) ease-(--ease-standard) hover:border-line-strong hover:bg-surface focus-visible:border-line-strong focus-visible:bg-surface"
        >
          <span>
            <span className="block text-sm text-muted">Next</span>
            <span className="block text-base font-semibold">{next.name}</span>
          </span>
          <span className="flex transition-transform duration-(--duration-fast) ease-(--ease-standard) group-hover:translate-x-1 group-focus-visible:translate-x-1">
            <ArrowRightIcon />
          </span>
        </a>
      )}
    </nav>
  );
}
