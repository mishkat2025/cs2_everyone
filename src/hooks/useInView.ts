// Two small hooks about whether something is on screen.
//
//   useReveal      marks an element the first time it scrolls into view, so index.css can play its entrance once
//   useIsWatched   tells a looping picture whether anyone can see it, so it can rest when nobody can

import { useEffect, useRef, useState, type RefObject } from 'react';

type Seen = (entry: IntersectionObserverEntry) => void;

// One observer for the whole page, however many elements are waiting.
let observer: IntersectionObserver | undefined;
const waiting = new Map<Element, Seen>();

function watch(element: Element, seen: Seen): () => void {
  observer ??= new IntersectionObserver((entries) => {
    for (const entry of entries) waiting.get(entry.target)?.(entry);
  });
  waiting.set(element, seen);
  observer.observe(element);
  return () => {
    waiting.delete(element);
    observer?.unobserve(element);
  };
}

const canWatch = () => typeof window !== 'undefined' && typeof window.IntersectionObserver === 'function';

/**
 * For an entrance that plays once, when the element is first scrolled into view.
 * Put both on the element: <div ref={reveal.ref} data-reveal={reveal.state}>.
 *
 * "wait" hides the element and "show" plays the entrance (see data-reveal in index.css). Where the browser
 * cannot tell us what is on screen, or the visitor has motion off, the element is simply shown.
 */
export function useReveal<T extends Element>(): { ref: RefObject<T | null>; state: 'wait' | 'show' } {
  const ref = useRef<T>(null);
  const [state, setState] = useState<'wait' | 'show'>(() => (canWatch() ? 'wait' : 'show'));

  useEffect(() => {
    const element = ref.current;
    if (!element || !canWatch()) {
      setState('show');
      return;
    }
    let stop: (() => void) | undefined = watch(element, (entry) => {
      if (!entry.isIntersecting) return;
      setState('show');
      stop?.(); // once is enough
      stop = undefined;
    });
    return () => stop?.();
  }, []);

  return { ref, state };
}

/**
 * True while the element is on screen and the tab is the one being looked at.
 * Until the browser has reported, the answer is `assume`: true suits a picture that should start at once,
 * false one that must not do anything before it is really seen.
 */
export function useIsWatched<T extends Element>(ref: RefObject<T | null>, assume = true): boolean {
  const [onScreen, setOnScreen] = useState(assume);
  const [tabShown, setTabShown] = useState(() => typeof document === 'undefined' || document.visibilityState !== 'hidden');

  useEffect(() => {
    const element = ref.current;
    if (!element || !canWatch()) return;
    return watch(element, (entry) => setOnScreen(entry.isIntersecting));
  }, [ref]);

  useEffect(() => {
    const onChange = () => setTabShown(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', onChange);
    return () => document.removeEventListener('visibilitychange', onChange);
  }, []);

  return onScreen && tabShown;
}
