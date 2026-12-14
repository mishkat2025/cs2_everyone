// The small picture in a topic's row on the home page: a miniature run of the topic's own steps.
//
// It is a still picture at rest. It plays when the visitor points at the row or moves the keyboard focus to
// it, and on a touch screen when the row is scrolled into view. It never plays just because the page opened,
// and never for visitors who have asked for less motion. At most four play at once (src/previews/index.ts).
// It is decoration: the row's text already says what the topic is, so assistive technology skips it.

import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { useIsWatched } from '../hooks/useInView';
import { useMotionPreference } from '../motion';
import { endTurn, loadPreviewKit, previewKind, takeTurn, whenFree, type PreviewKit } from '../previews';

/** How long each frame shows, and how long the last one is held before the loop starts again. */
// With 3 to 9 frames a loop lasts between 2 and 4 seconds.
export const FRAME = 320;
export const HOLD = 1400;

export function TopicPreview({ id, asked }: { id: string; asked: boolean }) {
  const kind = previewKind[id];
  const box = useRef<HTMLSpanElement>(null);
  const watched = useIsWatched(box, false);
  const motion = useMotionPreference();
  const scrolled = useSyncExternalStore(onFirstScroll, hasScrolled, () => false);

  // The drawing code is fetched the first time the row is seen.
  const [kit, setKit] = useState<PreviewKit>();
  useEffect(() => {
    if (!watched || kit) return;
    let wanted = true;
    loadPreviewKit(kind).then(
      (loaded) => wanted && setKit(() => loaded),
      () => {}, // No preview is not an error worth showing: the row still works.
    );
    return () => {
      wanted = false;
    };
  }, [watched, kit, kind]);
  const frames = useMemo(() => kit?.frames(id), [kit, id]);

  // Which frame is showing. Nothing means "at rest".
  const [at, setAt] = useState<number>();
  // On a touch screen a preview plays once each time its row is scrolled into view, then rests.
  const [played, setPlayed] = useState(false);
  useEffect(() => {
    if (watched) return;
    setPlayed(false);
    setAt(undefined);
  }, [watched]);

  const byScrolling = scrolled && !played && noHover();
  const wanted = motion === 'full' && watched && !!frames && frames.length > 1 && (asked || byScrolling);

  // A change of this number makes the preview ask for a turn again, after another one has finished.
  const [again, setAgain] = useState(0);
  const key = useRef({}).current;
  const stillAsked = useRef(asked);
  stillAsked.current = asked;

  useEffect(() => {
    if (!wanted || !frames) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    let stopped = false;
    const stop = () => {
      stopped = true;
      clearTimeout(timer);
      setAt(undefined);
    };
    // If the turn is taken away by a preview the visitor asked for, one that was only scrolled in asks again
    // and waits for a free place.
    const lose = () => {
      stop();
      if (!asked) setAgain((n) => n + 1);
    };
    if (!takeTurn(key, asked, lose)) return whenFree(() => setAgain((n) => n + 1));

    const last = frames.length - 1;
    let frame = 0;
    const show = () => {
      if (stopped) return;
      setAt(frame);
      if (frame < last) {
        frame++;
        timer = setTimeout(show, FRAME);
      } else {
        timer = setTimeout(() => {
          if (stopped) return;
          if (stillAsked.current) {
            // Still pointed at: go round again.
            frame = 0;
            show();
          } else {
            // Played once: back to the resting picture until the row leaves the screen and comes back.
            setPlayed(true);
          }
        }, HOLD);
      }
    };
    show();
    return () => {
      stop();
      endTurn(key);
    };
  }, [wanted, frames, asked, again, key]);

  // At rest: a frame from the middle of the run, where there is something to see, unless the kit says otherwise.
  const rest = frames ? (kit?.rest === 'last' ? frames.length - 1 : Math.floor(frames.length / 2)) : 0;
  const shown = frames?.[Math.min(at ?? rest, frames.length - 1)];

  return (
    <span
      ref={box}
      aria-hidden="true"
      className="mt-0.5 block h-14 w-20 shrink-0 overflow-hidden rounded-md border border-line bg-sunken"
    >
      {kit && shown !== undefined && <kit.Picture frame={shown} />}
    </span>
  );
}

/** A touch screen: there is no pointer to hover with, so scrolling a row into view plays its preview. */
const noHover = () => typeof matchMedia === 'function' && matchMedia('(hover: none)').matches;

// ---------- Has the visitor scrolled yet? ----------
// Until they have, nothing plays by itself: a preview must never start just because the page opened.
// (A finger moving or a wheel turning counts. The scroll event does not: browsers fire it when they restore
// the place on a reloaded page.)

let scrolledYet = false;
// Opening another page starts the count again: its rows wait for a new touch or wheel movement.
if (typeof window !== 'undefined') {
  window.addEventListener('hashchange', () => {
    scrolledYet = false;
  });
}
const hasScrolled = () => scrolledYet;

function onFirstScroll(tell: () => void) {
  if (scrolledYet) return () => {};
  const done = () => {
    scrolledYet = true;
    stop();
    tell();
  };
  const stop = () => {
    window.removeEventListener('wheel', done);
    window.removeEventListener('touchmove', done);
  };
  window.addEventListener('wheel', done, { passive: true });
  window.addEventListener('touchmove', done, { passive: true });
  return stop;
}
