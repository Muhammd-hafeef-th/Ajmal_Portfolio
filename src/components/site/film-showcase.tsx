"use client";

import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal, flushSync } from "react-dom";
import { useReducedMotion } from "motion/react";
import { Img } from "@/components/ui/img";
import { placeYear } from "@/lib/format";
import type { Film } from "@/lib/types";
import { filmFrame, formatDuration, spokenDuration } from "@/lib/video";
import { ArrowUpRight, PlayMark } from "./icons";
import { Reveal } from "./reveal";

/**
 * "Spaces in Motion": the homepage film collection.
 *
 * A screening-room composition rather than a gallery: one dark screen
 * showing the selected film's poster, its caption set like a film credit,
 * and a numbered index of the collection with running times. Only posters
 * (ordinary optimised images, loaded lazily) are on the page; no video is
 * requested until a visitor presses play, and the player itself is loaded
 * only when a visitor shows an interest in playing.
 */

type PlayerModule = typeof import("./film-player");
let playerModule: PlayerModule | null = null;
let playerPromise: Promise<PlayerModule> | null = null;
export function loadPlayer() {
  playerPromise ??= import("./film-player").then((m) => (playerModule = m));
  return playerPromise;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

export function FilmShowcase({ films }: { films: Film[] }) {
  const reduce = useReducedMotion();
  const [active, setActive] = useState(0);
  const [open, setOpen] = useState<{ film: Film; trigger: HTMLElement | null } | null>(null);
  const [, setReady] = useState(0);
  const stage = useRef<HTMLButtonElement>(null);
  const section = useRef<HTMLElement>(null);
  const gesture = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);

  const total = films.length;
  const many = total > 1;
  const film = films[Math.min(active, total - 1)];

  // Fetch the (small) player code once the films are near the screen, so a tap starts playback at once.
  useEffect(() => {
    const el = section.current;
    if (!el) return;
    const io = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          loadPlayer().catch(() => {});
          io.disconnect();
        }
      },
      { rootMargin: "300px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  if (!film) return null;

  const go = (dir: 1 | -1) => setActive((i) => (i + dir + total) % total);
  const play = (f: Film, trigger: HTMLElement | null) => {
    // Rendered synchronously, so the player can start the video within this tap (required on iOS).
    flushSync(() => setOpen({ film: f, trigger }));
    if (!playerModule) loadPlayer().then(() => setReady((n) => n + 1), () => {});
  };
  const select = (i: number) => {
    setActive(i);
    const top = stage.current?.getBoundingClientRect().top ?? 0;
    if (top < 0 || top > window.innerHeight * 0.6) {
      stage.current?.scrollIntoView({ behavior: reduce ? "auto" : "smooth", block: "start" });
    }
  };

  // Touch: a horizontal swipe on the screen changes film; vertical scrolling stays native.
  const onPointerDown = (e: PointerEvent) => {
    swiped.current = false;
    gesture.current = e.pointerType === "mouse" ? null : { x: e.clientX, y: e.clientY };
  };
  const onPointerUp = (e: PointerEvent) => {
    const g = gesture.current;
    gesture.current = null;
    if (!g || !many) return;
    const dx = e.clientX - g.x;
    const dy = e.clientY - g.y;
    if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(dy) * 1.4) {
      swiped.current = true;
      go(dx < 0 ? 1 : -1);
    }
  };
  const onKeyDown = (e: KeyboardEvent) => {
    if (!many) return;
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    go(e.key === "ArrowRight" ? 1 : -1);
  };

  // The selected poster and its neighbours, so changing film is instant; others load when selected.
  const layers = [...new Set([active, (active + 1) % total, (active - 1 + total) % total])];
  const frame = filmFrame(film.width, film.height);
  const meta = placeYear(film.location, film.year);
  const runtime = films.reduce((n, f) => n + (f.duration || 0), 0);
  const intent = () => void loadPlayer().catch(() => {});

  const arrows = (className: string) =>
    many && (
      <span className={`-mr-3 ${className}`}>
        <button type="button" aria-label="Previous film" onClick={() => go(-1)} className="grid h-11 w-11 place-items-center text-[18px]">
          ←
        </button>
        <button type="button" aria-label="Next film" onClick={() => go(1)} className="grid h-11 w-11 place-items-center text-[18px]">
          →
        </button>
      </span>
    );

  return (
    <section ref={section} id="films" aria-labelledby="films-title" className="mt-24 md:mt-48">
      <div className="frame">
        <div className="grid-12 items-end gap-y-4">
          <h2 id="films-title" className="heading col-span-12 text-[clamp(42px,12.4vw,64px)] md:col-span-8 md:text-[clamp(56px,5.8vw,98px)]">
            Spaces in Motion.
          </h2>
          <div className="col-span-12 flex items-end justify-between gap-6 md:col-span-4 md:flex-col md:items-end md:gap-5">
            <p className="meta max-w-[30ch] text-mute md:text-right">Architectural walkthroughs and cinematic visualizations.</p>
            {many && (
              <p className="meta flex shrink-0 items-center gap-4 tabular-nums">
                <span aria-hidden>
                  {pad2(active + 1)} <span className="text-mute">/ {pad2(total)}</span>
                </span>
                {arrows("hidden md:flex")}
              </p>
            )}
          </div>
        </div>
      </div>

      <Reveal className="frame-wide mt-7 md:mt-14">
        <button
          ref={stage}
          type="button"
          data-film-stage
          onClick={(e) => {
            if (swiped.current) return void (swiped.current = false);
            play(film, e.currentTarget);
          }}
          onPointerDown={onPointerDown}
          onPointerUp={onPointerUp}
          onPointerCancel={() => (gesture.current = null)}
          onPointerEnter={intent}
          onFocus={intent}
          onKeyDown={onKeyDown}
          aria-label={`Play film: ${film.title}, ${spokenDuration(film.duration)}`}
          aria-describedby={many ? "films-hint" : undefined}
          className="group relative block w-full scroll-mt-24 overflow-hidden bg-ink outline-offset-4 aspect-(--ar-m) md:aspect-video"
          style={{ "--ar-m": frame.mobileRatio, touchAction: "pan-y" } as CSSProperties}
        >
          {layers.map((i) => {
            const f = films[i];
            const fit = filmFrame(f.width, f.height);
            const focal =
              fit.mobileFit === "cover"
                ? { "--mx": `${f.poster.focal.x}%`, "--my": `${f.poster.focal.y}%` }
                : { "--mx": "50%", "--my": "50%" };
            const desk = fit.desktopFit === "cover" ? { "--fx": `${f.poster.focal.x}%`, "--fy": `${f.poster.focal.y}%` } : { "--fx": "50%", "--fy": "50%" };
            return (
              <span
                key={f.id}
                data-film-poster={f.id}
                aria-hidden={i !== active}
                className={`absolute inset-0 transition-opacity duration-700 ease-calm ${i === active ? "opacity-100" : "opacity-0"}`}
              >
                <Img
                  src={f.poster.url}
                  alt={i === active ? f.poster.alt : ""}
                  fill
                  sizes="(min-width: 1680px) 1560px, 100vw"
                  veil="dark"
                  style={{ ...focal, ...desk } as CSSProperties}
                  className={`focal-img transition-transform duration-[1600ms] ease-calm group-hover:scale-[1.02] ${
                    fit.mobileFit === "cover" ? "object-cover" : "object-contain"
                  } ${fit.desktopFit === "cover" ? "md:object-cover" : "md:object-contain"}`}
                />
              </span>
            );
          })}
          <span aria-hidden className="pointer-events-none absolute inset-0 grid place-items-center text-paper">
            <span className="film-play grid place-items-center rounded-full transition-transform duration-500 ease-calm group-hover:scale-[1.06]">
              <PlayMark size={64} className="h-14 w-14 md:h-[72px] md:w-[72px]" />
            </span>
          </span>
        </button>
      </Reveal>
      {many && (
        <p id="films-hint" className="sr-only">
          Use the left and right arrow keys to choose another film.
        </p>
      )}

      <div className="frame mt-4 md:mt-6">
        <div className="md-grid-12 items-baseline md:grid" aria-live="polite">
          <p className="meta flex items-baseline justify-between gap-4 text-mute md:col-span-2 md:block">
            <span>{film.category}</span>
            <span className="tabular-nums text-ink md:hidden">
              <span className="sr-only">Running time </span>
              {formatDuration(film.duration)}
            </span>
          </p>
          <div className="mt-2 md:col-span-6 md:mt-0">
            <h3 className="chapter-title">{film.title}</h3>
            {meta && <p className="mt-2 text-[14px] leading-snug text-mute">{meta}</p>}
          </div>
          <p className="meta hidden tabular-nums md:col-span-2 md:block">
            <span className="sr-only">Running time </span>
            {formatDuration(film.duration)}
          </p>
          <div className="mt-4 flex items-center justify-between gap-4 md:col-span-2 md:mt-0 md:flex-col md:items-end md:gap-1.5">
            <button
              type="button"
              onClick={(e) => play(film, e.currentTarget)}
              onPointerEnter={intent}
              onFocus={intent}
              className="group/play -ml-1 inline-flex h-11 items-center gap-2.5 px-1 text-[15px] md:-mr-1 md:ml-0 md:text-[14px]"
            >
              <span className="link">Play film</span>
              <ArrowUpRight size={13} className="transition-transform duration-500 ease-calm group-hover/play:-translate-y-0.5 group-hover/play:translate-x-0.5" />
            </button>
            {arrows("flex md:hidden")}
            {film.project && (
              <a href={film.project.href} className="group/proj hidden h-8 items-center gap-2 text-[14px] text-mute hover:text-ink md:inline-flex">
                <span className="link">View project</span>
                <ArrowUpRight size={12} />
              </a>
            )}
          </div>
          {film.project && (
            <a href={film.project.href} className="-mt-1 inline-flex h-11 items-center gap-2 text-[14px] text-mute md:hidden">
              <span className="link-static">View project</span>
              <ArrowUpRight size={12} />
            </a>
          )}
        </div>
      </div>

      {many && (
        <div className="frame mt-14 md:mt-24">
          <p className="meta flex items-baseline justify-between gap-6 pb-3 text-mute md:pb-4">
            <span>All films</span>
            <span className="tabular-nums">
              {pad2(total)} films · {formatDuration(runtime)}
            </span>
          </p>
          <ol className="border-t border-line" aria-label="All films">
            {films.map((f, i) => (
              <li key={f.id} className="border-b border-line">
                <button
                  type="button"
                  aria-current={i === active ? "true" : undefined}
                  onClick={() => select(i)}
                  className={`group/row relative grid min-h-14 w-full grid-cols-[2.25rem_minmax(0,1fr)_auto] items-baseline gap-x-3 py-4 text-left transition-colors duration-300 md:grid-cols-12 md:gap-x-(--gap) md:py-5 ${
                    i === active ? "text-ink" : "text-mute hover:text-ink"
                  }`}
                >
                  <span className="meta tabular-nums md:col-span-2">{pad2(i + 1)}</span>
                  <span className="text-[17px] leading-tight font-medium tracking-[-0.02em] [overflow-wrap:anywhere] md:col-span-5 md:text-[clamp(18px,1.55vw,24px)]">
                    {f.title}
                    <span className="meta mt-1 block font-normal tracking-normal md:hidden">{f.category}</span>
                  </span>
                  <span className="meta hidden md:col-span-3 md:block">{f.category}</span>
                  <span className="meta text-right tabular-nums md:col-span-2">{formatDuration(f.duration)}</span>
                  <span
                    aria-hidden
                    className={`absolute -bottom-px left-0 h-px w-full origin-left bg-ink transition-transform duration-700 ease-calm ${
                      i === active ? "scale-x-100" : "scale-x-0"
                    }`}
                  />
                </button>
              </li>
            ))}
          </ol>
        </div>
      )}

      {open &&
        createPortal(
          playerModule ? (
            <playerModule.FilmPlayer film={open.film} returnFocus={open.trigger} onClose={() => setOpen(null)} />
          ) : (
            <PlayerShell title={open.film.title} onClose={() => setOpen(null)} />
          ),
          document.body,
        )}
    </section>
  );
}

/** Shown for the moment it takes to fetch the player on a slow connection. */
function PlayerShell({ title, onClose }: { title: string; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  useEffect(() => close.current?.focus({ preventScroll: true }), []);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${title} — film player`}
      onKeyDown={(e) => e.key === "Escape" && onClose()}
      className="fixed inset-0 z-[70] flex flex-col bg-[#0b0b0b] text-paper"
    >
      <div className="frame flex items-center justify-end pt-[env(safe-area-inset-top)]">
        <button ref={close} type="button" onClick={onClose} className="-mr-2 flex h-11 items-center px-2 text-[14px] md:my-3 md:text-[13px]">
          <span className="link">Close</span>
        </button>
      </div>
      <div className="grid flex-1 place-items-center" role="status" aria-label="Loading the player">
        <span className="img-spinner" />
      </div>
    </div>
  );
}
