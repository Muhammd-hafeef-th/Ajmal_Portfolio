"use client";

import { useEffect, useRef, useState, type MouseEvent } from "react";

/**
 * Loading and failure states for photographs, shared by every image on the site.
 *
 * The photograph itself is never hidden: a veil in the placeholder colour lies
 * over it while it loads and fades away when it is ready (or not at all when
 * it was already in the browser cache). A thin spinner appears only if an
 * image near the viewport takes longer than ~0.3 s, so fast connections never
 * see one. A failed image is retried once automatically, then shows a quiet
 * "Image unavailable · Retry" panel instead of the browser's broken-image icon.
 */
export type ImageState = "idle" | "loading" | "loaded" | "instant" | "error";
export type VeilTone = "soft" | "paper" | "dark";

// One observer for every image: indicators are only drawn near the viewport.
let io: IntersectionObserver | null = null;
const watchers = new Map<Element, (near: boolean) => void>();
function watchNear(el: Element, cb: (near: boolean) => void) {
  io ??= new IntersectionObserver((entries) => entries.forEach((e) => watchers.get(e.target)?.(e.isIntersecting)), {
    rootMargin: "120px",
  });
  watchers.set(el, cb);
  io.observe(el);
  return () => {
    io?.unobserve(el);
    watchers.delete(el);
  };
}

export function useImageLoad() {
  const ref = useRef<HTMLImageElement>(null);
  const [state, setState] = useState<ImageState>("idle");
  const [attempt, setAttempt] = useState(0);
  const [near, setNear] = useState(false);
  const autoRetried = useRef(false);

  // After hydration (and after every retry): was the image already there?
  // A passive effect, not a layout effect: it must never hold up the first
  // paint (measured: a layout effect here delayed the LCP image by ~120 ms on a
  // throttled phone). Until it runs nothing covers the image.
  useEffect(() => {
    const img = ref.current;
    if (!img) return;
    if (img.complete && img.naturalWidth > 0) setState((s) => (s === "loaded" ? s : "instant"));
    else if (img.complete && img.currentSrc) {
      // It failed before the page was interactive (a lazy image not yet
      // fetched is not "complete" and has no currentSrc).
      if (autoRetried.current) setState("error");
      else {
        autoRetried.current = true;
        setState("loading");
        setAttempt((a) => a + 1);
      }
    } else setState("loading");
  }, [attempt]);

  useEffect(() => {
    if (state !== "loading" || !ref.current) return;
    return watchNear(ref.current, setNear);
  }, [state, attempt]);

  const onLoad = () => setState((s) => (s === "instant" ? s : "loaded"));
  const onError = () => {
    if (!autoRetried.current) {
      autoRetried.current = true;
      window.setTimeout(() => setAttempt((a) => a + 1), 1200);
      return;
    }
    setState("error");
  };
  const retry = () => {
    setState("loading");
    setAttempt((a) => a + 1);
  };
  return { ref, state, attempt, near, onLoad, onError, retry };
}

const TONE: Record<VeilTone, string> = {
  soft: "bg-soft text-ink",
  paper: "bg-paper text-ink",
  dark: "bg-ink text-paper",
};

export function ImageVeil({
  state,
  near,
  tone = "soft",
  onRetry,
  errorOnly = false,
}: {
  state: ImageState;
  near: boolean;
  tone?: VeilTone;
  onRetry: () => void;
  /** For the page's preloaded (LCP) image: nothing over it while it loads, only the failure fallback. */
  errorOnly?: boolean;
}) {
  const [gone, setGone] = useState(false);
  const [shown, setShown] = useState(state);
  if (shown !== state) {
    setShown(state);
    if (state === "loading" || state === "error") setGone(false);
  }
  if (state === "idle" || state === "instant" || gone || (errorOnly && state !== "error")) return null;

  const retry = (e: MouseEvent) => {
    // The veil can sit inside a link or button (a project card, a gallery frame): retry, don't navigate.
    e.preventDefault();
    e.stopPropagation();
    onRetry();
  };

  return (
    <span
      aria-hidden={state !== "error"}
      data-image-state={state}
      onTransitionEnd={() => state === "loaded" && setGone(true)}
      className={`img-veil absolute inset-0 grid place-items-center transition-opacity duration-[420ms] ease-calm ${TONE[tone]} ${
        state === "loaded" ? "pointer-events-none opacity-0" : state === "error" ? "" : "pointer-events-none"
      }`}
    >
      {state === "loading" && near && <span className="img-spinner" />}
      {state === "error" && (
        <span className="meta flex flex-col items-center gap-2 text-center opacity-70">
          <span>Image unavailable</span>
          <span onClick={retry} className="link-static cursor-pointer py-2">
            Retry
          </span>
        </span>
      )}
    </span>
  );
}
