// The front page and the overview of one area: every topic on the site, laid
// out as a table of contents.

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { getMotionPreference, useMotionPreference } from '../motion';
import { ArrayBars } from '../dsa/ArrayBars';
// Only quick sort is needed here, so the front page does not carry the other algorithms.
import { quickSort } from '../dsa/sorting';
import { useIsWatched, useReveal } from '../hooks/useInView';
import { areas, sectionsFor, topics, type Area, type Topic } from '../topics';
import { previewKind } from '../previews';
import { GroupGlyph } from './GroupGlyph';
import { PauseIcon, PlayIcon } from './Icons';
import { TopicPreview } from './TopicPreview';
import { StepNote } from './ui';

export function HomePage({ area }: { area?: Area }) {
  return (
    <div className="space-y-14 pb-6">
      {area ? <AreaIntro area={area} /> : <Hero />}
      {(area ? [area] : areas).map((shown) => (
        <Catalogue key={shown.id} area={shown} withHeading={!area} />
      ))}
    </div>
  );
}

function Hero() {
  const pictures = useMotionPreference() === 'full' ? 'full' : 'less';
  return (
    <section className="grid items-center gap-x-12 gap-y-8 pt-2 xl:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div>
        <h1 className="enter m-0 text-5xl leading-[1.02] font-extrabold tracking-tight text-ink sm:text-6xl 2xl:text-7xl">
          Computer science, one step at a time
        </h1>
        <p style={order(1)} className="enter mt-6 mb-0 max-w-[58ch] text-xl leading-relaxed text-ink-2">
          {topics.length} simulations you can play, pause and rewind. Give a cipher your own message, a sort your own
          numbers or an attack its own target, and watch every step happen with the code beside it.
        </p>
        <ul style={order(2)} className="enter m-0 mt-8 flex list-none flex-wrap gap-x-8 gap-y-3 p-0">
          {areas.map((area) => (
            <li key={area.id} data-area={area.id}>
              <a href={`#${area.id}`} className="group flex items-center gap-2.5 text-lg font-semibold text-ink no-underline">
                <span aria-hidden="true" className="h-4 w-4 rounded-sm bg-area" />
                <span className="underline decoration-line-strong decoration-2 underline-offset-4 transition-colors duration-(--duration-fast) group-hover:decoration-area group-focus-visible:decoration-area">
                  {area.name}
                </span>
                <span className="font-mono text-sm font-normal text-muted">
                  {topics.filter((topic) => topic.area === area.id).length}
                </span>
              </a>
            </li>
          ))}
        </ul>
      </div>
      {/* The entrance belongs to this box, not to the board, so it does not replay when the board is redrawn. */}
      <div style={order(3)} className="enter min-w-0">
        {/* The bars read the motion choice only when first drawn, so the board is redrawn when it changes. */}
        <LiveBoard key={pictures} />
      </div>
    </section>
  );
}

/** Where an element comes in a staggered entrance: 0 first, then 1, 2 ... (read by .enter in index.css). */
const order = (place: number) => ({ '--order': place }) as CSSProperties;

const BOARD_VALUES = [34, 12, 78, 5, 56, 91, 23, 67, 45, 8, 71, 29];

/** Quick sort playing on a loop: the front page opens with the thing the site does. */
function LiveBoard() {
  const [round, setRound] = useState(0);
  // A different starting order each time round, so the loop does not look canned.
  const values = useMemo(() => BOARD_VALUES.map((_, i) => BOARD_VALUES[(i * 5 + round * 7) % BOARD_VALUES.length]), [round]);
  const steps = useMemo(() => quickSort.run(values), [quickSort, values]);
  const [step, setStep] = useState(0);
  // It starts by itself only for visitors who have motion fully on. Anyone can still press play.
  const [playing, setPlaying] = useState(() => getMotionPreference() === 'full');
  const motion = useMotionPreference();
  const before = useRef(motion);
  useEffect(() => {
    if (before.current === 'full' && motion !== 'full') setPlaying(false);
    before.current = motion;
  }, [motion]);

  // The loop rests while it is scrolled out of view or the tab is in the background.
  const board = useRef<HTMLElement>(null);
  const watched = useIsWatched(board);

  useEffect(() => {
    if (!playing || !watched) return;
    const atEnd = step >= steps.length;
    // Hold the finished array for a moment, then shuffle and go again.
    const timer = setTimeout(
      () => {
        if (atEnd) {
          setRound((old) => old + 1);
          setStep(0);
        } else setStep(step + 1);
      },
      atEnd ? 2600 : 520,
    );
    return () => clearTimeout(timer);
  }, [playing, watched, step, steps.length]);

  const current = steps[Math.min(step, steps.length) - 1];
  const shown = current ?? {
    array: values,
    ids: values.map((_, i) => i),
    compare: [],
    moved: [],
    sorted: [],
    stack: [],
    pointers: {},
    note: '',
    line: -1,
    comparisons: 0,
    moves: 0,
  };

  return (
    <figure ref={board} className="m-0 min-w-0 rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <figcaption className="mb-3 flex items-center justify-between gap-3">
        <span className="text-base font-semibold text-ink">
          Quick sort, live
          <span className="ml-3 font-mono text-sm font-normal text-muted tabular-nums">
            {shown.comparisons} comparisons, {shown.moves} swaps
          </span>
        </span>
        <button
          type="button"
          onClick={() => setPlaying(!playing)}
          aria-label={playing ? 'Pause the animation' : 'Play the animation'}
          className="flex h-8 w-8 items-center justify-center rounded-lg border border-line-strong bg-raised pointer-coarse:h-11 pointer-coarse:w-11 text-ink transition-[border-color,scale] duration-(--duration-fast) ease-(--ease-standard) hover:border-muted active:scale-[0.96] active:duration-(--duration-instant)"
        >
          {playing ? <PauseIcon /> : <PlayIcon />}
        </button>
      </figcaption>
      <ArrayBars step={shown} max={Math.max(...BOARD_VALUES)} />
      {/* Room for the longest note, so the text below does not jump as notes of two to four lines take turns. */}
      <div className="mt-3 max-xl:min-h-[4.75rem] max-sm:min-h-[6.375rem]">
        <StepNote>{current ? current.note : 'Twelve numbers, about to be sorted.'}</StepNote>
      </div>
      <p className="m-0 mt-3 text-sm text-muted">
        Every page works like this one.{' '}
        <a href="#quick-sort" className="font-semibold text-accent-ink">
          Open quick sort
        </a>{' '}
        to step through it with your own numbers.
      </p>
    </figure>
  );
}

function AreaIntro({ area }: { area: Area }) {
  const count = topics.filter((topic) => topic.area === area.id).length;
  return (
    <header className="enter">
      <p className="m-0 flex items-center gap-2 text-sm font-medium text-muted">
        <span aria-hidden="true" className="h-3 w-3 rounded-sm bg-area" />
        {count} topics
      </p>
      <h1 className="mt-3 mb-0 text-5xl leading-[1.05] font-extrabold tracking-tight text-ink sm:text-6xl">{area.name}</h1>
      <p className="mt-4 mb-0 max-w-[62ch] text-xl leading-relaxed text-ink-2">{area.blurb}</p>
    </header>
  );
}

/** One area's topics, group by group. */
function Catalogue({ area, withHeading }: { area: Area; withHeading: boolean }) {
  const sections = sectionsFor(area.id);
  // On an area page there is no area heading, so the group headings sit straight under the page title.
  const GroupHeading = withHeading ? 'h3' : 'h2';
  return (
    <section data-area={area.id} aria-label={area.name}>
      {withHeading && (
        <Revealed className="relative mb-2 flex flex-wrap items-end justify-between gap-x-10 gap-y-2 border-b-[3px] border-transparent pb-4">
          <h2 className="m-0 text-4xl font-extrabold tracking-tight text-ink">
            <a href={`#${area.id}`} className="text-ink no-underline hover:underline">
              {area.name}
            </a>
          </h2>
          <p className="m-0 max-w-[62ch] text-base leading-relaxed text-ink-2">{area.blurb}</p>
          {/* The rule in the area's colour, laid exactly over the box's own (clear) bottom border. It is drawn from the left when the heading comes into view. */}
          <span aria-hidden="true" className="accent-line absolute inset-x-0 top-full border-b-[3px] border-area" />
        </Revealed>
      )}

      {sections.map((section) => (
        <Revealed
          key={section.title}
          className="grid gap-x-8 gap-y-3 border-b border-line py-6 last:border-b-0 lg:grid-cols-[15rem_minmax(0,1fr)]"
        >
          <div className="flex items-start gap-3 lg:flex-col">
            <GroupGlyph group={section.title} />
            <GroupHeading className="m-0 text-lg leading-snug font-bold text-ink">{section.title}</GroupHeading>
          </div>
          <ul className="m-0 grid list-none gap-x-6 gap-y-1 p-0 sm:grid-cols-2 2xl:grid-cols-3">
            {section.items.map((topic) => (
              <li key={topic.id}>
                <TopicRow topic={topic} />
              </li>
            ))}
          </ul>
        </Revealed>
      ))}
    </section>
  );
}

/** One topic in the list: its name and summary, and its small live preview if it has one. */
function TopicRow({ topic }: { topic: Topic }) {
  const hasPreview = topic.id in previewKind;
  // Pointing at the row, or moving the keyboard focus to it, plays the preview.
  // The two are kept apart, so the preview goes on while either still holds.
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  return (
    <a
      href={`#${topic.id}`}
      // A finger that touches the row to scroll the page is not pointing at it.
      onPointerEnter={hasPreview ? (event) => event.pointerType !== 'touch' && setHovered(true) : undefined}
      onPointerLeave={hasPreview ? () => setHovered(false) : undefined}
      onFocus={hasPreview ? () => setFocused(true) : undefined}
      onBlur={hasPreview ? () => setFocused(false) : undefined}
      className="group @container block h-full rounded-lg border-l-[3px] border-transparent py-2 pr-2 pl-3 no-underline transition-colors duration-(--duration-fast) ease-(--ease-standard) hover:border-area hover:bg-surface focus-visible:border-area focus-visible:bg-surface"
    >
      {/* Picture beside the text, or above it when the row is too narrow to leave the text room. */}
      <span className="flex flex-col gap-2 @min-[16rem]:flex-row @min-[16rem]:gap-3">
        {hasPreview && <TopicPreview id={topic.id} asked={hovered || focused} />}
        <span className="block min-w-0">
          <span className="block text-base font-semibold text-ink group-hover:underline">{topic.name}</span>
          <span className="mt-0.5 line-clamp-2 block text-sm leading-snug text-muted">{topic.summary}</span>
        </span>
      </span>
    </a>
  );
}

/** A block that fades up the first time it is scrolled into view, and then stays. */
function Revealed({ className, children }: { className: string; children: ReactNode }) {
  const reveal = useReveal<HTMLDivElement>();
  return (
    <div ref={reveal.ref} data-reveal={reveal.state} className={className}>
      {children}
    </div>
  );
}
