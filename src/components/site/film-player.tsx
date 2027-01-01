"use client";

import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from "react";
import { cloudinaryUrl, isCloudinary } from "@/lib/media";
import { lockScroll } from "@/lib/scroll-lock";
import { placeYear } from "@/lib/format";
import type { Film } from "@/lib/types";
import { formatDuration } from "@/lib/video";
import { ArrowUpRight, PlayMark } from "./icons";

type Status = "starting" | "playing" | "paused" | "buffering" | "blocked" | "ended" | "error";

/** Waiting longer than this for the first frame (or while buffering) shows the error panel instead. */
const STALL_LIMIT_MS = 30000;

export const posterSrc = (film: Film, width = 1600) =>
  isCloudinary(film.poster.url) ? cloudinaryUrl(film.poster.url, width) : film.poster.url;

/** Pause every other video on the page: only one film plays at a time. */
function pauseOthers(except: HTMLVideoElement) {
  document.querySelectorAll("video").forEach((v) => v !== except && !v.paused && v.pause());
}

/**
 * The film player: a dark, full-screen layer over the page with the browser's
 * own video controls (play and pause, seeking, time, volume and mute,
 * captions, fullscreen), which are accessible and work with touch and
 * keyboard. Playback is chosen on the device: native HLS (Safari, iOS),
 * hls.js loaded on demand where the browser supports Media Source, or the
 * MP4 file. Closing pauses, stops the stream and releases it, restores the
 * page's scroll position and returns focus to the button that opened it.
 */
/** Data Saver or a slow mobile connection: adaptive streaming suits these better than one MP4. */
function constrainedConnection() {
  const c = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection;
  return c?.saveData === true || /(^|-)(2g|3g)$/.test(c?.effectiveType ?? "");
}

export function FilmPlayer({
  film,
  onClose,
  returnFocus,
  autoPlay = true,
}: {
  film: Film;
  onClose: () => void;
  returnFocus?: HTMLElement | null;
  autoPlay?: boolean;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const dialog = useRef<HTMLDivElement>(null);
  const closeBtn = useRef<HTMLButtonElement>(null);
  const detach = useRef<(() => void) | null>(null);
  const fallbackRef = useRef<() => void>(() => {});
  const [status, setStatus] = useState<Status>("starting");
  const [attempt, setAttempt] = useState(0);
  const [started, setStarted] = useState(false);

  // Choose the source and start: synchronously when the browser plays HLS or MP4 itself, so
  // playback begins within the visitor's tap.
  useLayoutEffect(() => {
    const v = video.current;
    if (!v) return;
    let cancelled = false;
    let fellBack = false;
    pauseOthers(v);

    const start = () => {
      if (cancelled) return;
      if (!autoPlay) return setStatus("blocked");
      v.play().catch((err: DOMException) => {
        if (!cancelled && err?.name === "NotAllowedError") setStatus("blocked");
      });
    };
    const playFile = () => {
      detach.current?.();
      detach.current = null;
      v.src = film.file;
      start();
    };
    const native = film.hls ? v.canPlayType("application/vnd.apple.mpegurl") !== "" : false;
    const mse = "MediaSource" in window || "ManagedMediaSource" in window;
    let direct = false; // playing the MP4 as the first choice (a short film)

    // hls.js wherever Media Source Extensions exist: it starts at a quality that suits the
    // connection, whereas some native players (recent Chrome) start at the lowest rendition.
    // iPhone Safari (no classic MSE) keeps its native HLS.
    const classicMse = "MediaSource" in window;
    const adaptive = () => {
      if (film.hls && native && !classicMse) {
        v.src = film.hls;
        start();
      } else if (film.hls && mse) {
        import("./film-stream")
          .then(({ attachHls }) => {
            if (cancelled) return;
            detach.current = attachHls(v, film.hls!, fallback);
            if (detach.current) start();
            else fallback();
          })
          .catch(fallback);
      } else {
        fellBack = true;
        playFile();
      }
    };
    // Something failed: a short film's MP4 falls back to adaptive streaming, adaptive
    // streaming to the MP4; each only once.
    const fallback = () => {
      if (cancelled) return;
      if (direct) {
        direct = false;
        fellBack = true; // the MP4 has been tried
        if (film.hls) return adaptive();
        return setStatus("error");
      }
      if (fellBack || !film.hls) return setStatus("error");
      fellBack = true;
      playFile();
    };
    fallbackRef.current = fallback;

    if (film.preferFile && !constrainedConnection()) {
      // Short film: the full-quality MP4 from the first frame, served again from the browser cache on replay.
      direct = true;
      v.src = film.file;
      start();
    } else {
      adaptive();
    }

    return () => {
      cancelled = true;
      // Stop and release everything: no audio, no buffering, no network after closing.
      v.pause();
      detach.current?.();
      detach.current = null;
      v.removeAttribute("src");
      v.load();
    };
  }, [film, attempt, autoPlay]);

  // Page scroll, focus, visibility.
  useEffect(() => {
    const unlock = lockScroll();
    // The page keeps a stable scrollbar gutter; paint it dark too while the player is open.
    const root = document.documentElement;
    const rootBackground = root.style.background;
    root.style.background = "#0b0b0b";
    closeBtn.current?.focus({ preventScroll: true });
    const onHidden = () => document.hidden && video.current?.pause();
    document.addEventListener("visibilitychange", onHidden);
    return () => {
      document.removeEventListener("visibilitychange", onHidden);
      root.style.background = rootBackground;
      unlock();
      returnFocus?.focus?.({ preventScroll: true });
    };
  }, [returnFocus]);

  // Never an endless spinner: a start or a stall that goes on too long becomes an error with Retry.
  useEffect(() => {
    if (status !== "starting" && status !== "buffering") return;
    const t = window.setTimeout(() => setStatus((s) => (s === "starting" || s === "buffering" ? "error" : s)), STALL_LIMIT_MS);
    return () => window.clearTimeout(t);
  }, [status, attempt]);

  const retry = () => {
    setStatus("starting");
    setAttempt((a) => a + 1);
  };
  const resume = () => {
    const v = video.current;
    if (!v) return;
    setStatus("starting");
    v.play().catch(() => setStatus("blocked"));
  };

  const onKey = (e: KeyboardEvent) => {
    const v = video.current;
    if (e.key === "Escape") {
      e.preventDefault();
      return onClose();
    }
    if (e.key === "Tab") {
      // Keep focus inside the player.
      const items = [...(dialog.current?.querySelectorAll<HTMLElement>("button, a[href], video") ?? [])].filter((el) => el.offsetParent !== null);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
      return;
    }
    if (!v) return;
    const target = e.target as HTMLElement;
    // The video's own controls handle keys while they have focus; buttons handle Space and Enter.
    if (target === v || (target.closest("button, a") && (e.key === " " || e.key === "Enter"))) return;
    if (e.key === " " || e.key === "k") {
      e.preventDefault();
      if (v.paused) resume();
      else v.pause();
    } else if (e.key === "ArrowRight") v.currentTime = Math.min(v.duration || Infinity, v.currentTime + 5);
    else if (e.key === "ArrowLeft") v.currentTime = Math.max(0, v.currentTime - 5);
    else if (e.key === "m") v.muted = !v.muted;
    else if (e.key === "f") {
      const el = v as HTMLVideoElement & { webkitEnterFullscreen?: () => void };
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
      else if (el.requestFullscreen) el.requestFullscreen().catch(() => {});
      else el.webkitEnterFullscreen?.();
    }
  };

  const ratio = film.width && film.height ? film.width / film.height : 16 / 9;
  const poster = posterSrc(film);
  const showPoster = !started || status === "error";
  const spinning = status === "starting" || status === "buffering";
  const place = placeYear(film.location, film.year);

  return (
    <div
      ref={dialog}
      role="dialog"
      aria-modal="true"
      aria-label={`${film.title} — film player`}
      data-film-player={film.id}
      data-status={status}
      onKeyDown={onKey}
      className="fixed inset-0 z-[70] flex flex-col bg-[#0b0b0b] text-paper animate-[fade_0.35s_var(--ease-calm)_both]"
    >
      <div className="frame flex items-center justify-between gap-6 pt-[env(safe-area-inset-top)]">
        <p className="meta min-w-0 truncate py-3 md:py-5">
          <span>{film.title}</span>
          <span className="text-paper/55"> — {film.category}</span>
        </p>
        <button ref={closeBtn} type="button" onClick={onClose} className="-mr-2 flex h-11 shrink-0 items-center px-2 text-[14px] md:text-[13px]">
          <span className="link">Close</span>
        </button>
      </div>

      <div className="film-screen relative min-h-0 flex-1 md:mx-10 xl:mx-[60px]">
        <div className="absolute inset-0 grid place-items-center">
          <div className="film-box relative" style={{ "--r": ratio } as CSSProperties}>
            <video
              ref={video}
              className="absolute inset-0 h-full w-full bg-black"
              controls={status !== "error"}
              playsInline
              preload="none"
              crossOrigin="anonymous"
              poster={poster}
              aria-label={film.title}
              onPlaying={() => {
                setStarted(true);
                setStatus("playing");
              }}
              onPause={() => setStatus((s) => (s === "error" || s === "blocked" ? s : "paused"))}
              onWaiting={() => setStatus((s) => (s === "paused" ? s : "buffering"))}
              onCanPlay={() => setStatus((s) => (s === "buffering" ? (video.current?.paused ? "paused" : "playing") : s))}
              onEnded={() => setStatus("ended")}
              onError={() => {
                // With hls.js attached, errors are handled there; otherwise try the MP4 once.
                if (!detach.current) fallbackRef.current();
              }}
            >
              {film.captions && <track kind="captions" src={film.captions.url} srcLang={film.captions.lang} label={film.captions.label} />}
            </video>

            {/* The poster stays until the first frame, then fades into the film. */}
            {/* eslint-disable-next-line @next/next/no-img-element -- the same Cloudinary-sized URL as the video's poster */}
            <img
              src={poster}
              alt=""
              aria-hidden
              className={`pointer-events-none absolute inset-0 h-full w-full object-contain transition-opacity duration-500 ease-calm ${showPoster ? "opacity-100" : "opacity-0"}`}
            />

            {spinning && (
              <span className="pointer-events-none absolute inset-0 grid place-items-center text-paper" role="status" aria-label={status === "buffering" ? "Buffering" : "Loading"}>
                <span className="img-spinner" />
              </span>
            )}

            {status === "blocked" && (
              <button type="button" onClick={resume} className="absolute inset-0 grid place-items-center text-paper" aria-label={`Play ${film.title}`}>
                <span className="film-play grid place-items-center rounded-full">
                  <PlayMark size={72} />
                </span>
              </button>
            )}

            {status === "error" && (
              <div role="alert" className="absolute inset-0 flex flex-col items-center justify-center gap-5 bg-black/55 px-6 text-center">
                <p className="text-[15px]">This film could not be played just now.</p>
                <div className="flex items-center gap-8 text-[14px]">
                  <button type="button" onClick={retry} className="h-11 px-1">
                    <span className="link-static">Retry</span>
                  </button>
                  <button type="button" onClick={onClose} className="h-11 px-1 text-paper/70">
                    <span className="link">Close</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      <div className="frame meta flex items-center justify-between gap-6 pt-3 pb-[max(12px,env(safe-area-inset-bottom))] text-paper/60 md:py-5">
        <span className="min-w-0 truncate tabular-nums">
          {formatDuration(film.duration)}
          {place && <span> · {place}</span>}
        </span>
        {film.project && (
          <a href={film.project.href} className="group inline-flex h-11 shrink-0 items-center gap-2 text-paper">
            <span className="link">View project</span>
            <ArrowUpRight size={12} />
          </a>
        )}
      </div>
    </div>
  );
}
