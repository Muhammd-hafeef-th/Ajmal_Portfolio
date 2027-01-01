"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Img } from "@/components/ui/img";
import { lockScroll } from "@/lib/scroll-lock";
import type { ProjectImage } from "@/lib/types";

const ZOOM = 2.4;
/** Drawings zoom further so room names and dimensions stay readable on a phone. */
const DRAWING_ZOOM = 4.5;
const clamp = (n: number) => Math.min(100, Math.max(0, n));

/**
 * Minimal fullscreen viewer: white and image-only. Keyboard (← → Esc, +/−),
 * swipe, and double-tap or the Zoom button to look closer (drag to pan).
 */
export function Lightbox({
  images,
  index,
  onIndex,
  title,
}: {
  images: ProjectImage[];
  index: number | null;
  onIndex: (i: number | null) => void;
  title: string;
}) {
  const isOpen = index !== null;
  const total = images.length;
  const closeRef = useRef<HTMLButtonElement>(null);
  const closeMobileRef = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<HTMLElement | null>(null);
  const stage = useRef<HTMLDivElement>(null);
  const gesture = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const lastTap = useRef<{ t: number; x: number; y: number } | null>(null);
  const [zoom, setZoom] = useState<{ x: number; y: number } | null>(null);
  const [panning, setPanning] = useState(false);

  // Zoom resets whenever the image changes.
  const [shown, setShown] = useState(index);
  if (shown !== index) {
    setShown(index);
    setZoom(null);
  }

  const go = useCallback(
    (dir: 1 | -1) => {
      if (index === null || total < 2) return;
      onIndex((index + dir + total) % total);
    },
    [index, onIndex, total],
  );
  const close = useCallback(() => onIndex(null), [onIndex]);

  useEffect(() => {
    if (!isOpen) return;
    returnFocus.current = document.activeElement as HTMLElement | null;
    const unlock = lockScroll();
    [closeRef.current, closeMobileRef.current]
      .find((el) => el && el.offsetParent !== null)
      ?.focus({ preventScroll: true });
    return () => {
      unlock();
      // Back to the image that was opened, without moving the page.
      returnFocus.current?.focus?.({ preventScroll: true });
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return zoom ? setZoom(null) : close();
      if (e.key === "ArrowRight") go(1);
      else if (e.key === "ArrowLeft") go(-1);
      else if (e.key === "+" || e.key === "=") setZoom((z) => z ?? { x: 50, y: 50 });
      else if (e.key === "-") setZoom(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, go, close, zoom]);

  const pointAt = (clientX: number, clientY: number) => {
    const r = stage.current!.getBoundingClientRect();
    return { x: clamp(((clientX - r.left) / r.width) * 100), y: clamp(((clientY - r.top) / r.height) * 100) };
  };

  // Preload neighbours for instant navigation.
  const neighbours =
    index === null || total < 2 ? [] : [images[(index + 1) % total], images[(index - 1 + total) % total]];
  const image = index === null ? null : images[index];
  const factor = image?.layout === "drawing" ? DRAWING_ZOOM : ZOOM;

  const zoomLabel = zoom ? "Fit" : "Zoom";
  const toggleZoom = () => setZoom((z) => (z ? null : { x: 50, y: 50 }));
  const btn = "flex h-11 items-center";

  return (
    <AnimatePresence>
      {isOpen && image && (
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-label={`${title} — image viewer`}
          className="fixed inset-0 z-[60] flex flex-col bg-paper pt-[env(safe-area-inset-top)] pb-[env(safe-area-inset-bottom)]"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
        >
          <div className="frame meta flex items-center justify-between gap-6 py-1.5 md:py-5">
            <span className="flex shrink-0 items-center gap-6">
              <span aria-live="polite" className="whitespace-nowrap tabular-nums">
                {String(index + 1).padStart(2, "0")} <span className="text-mute">/ {String(total).padStart(2, "0")}</span>
              </span>
              <button type="button" onClick={toggleZoom} className={`${btn} hidden md:flex`} aria-pressed={!!zoom}>
                <span className="link">{zoomLabel}</span>
              </button>
            </span>
            <span className="min-w-0 truncate text-right text-mute md:hidden">{image.alt || title}</span>
            <button ref={closeRef} type="button" onClick={close} className={`${btn} hidden text-[13px] md:flex`}>
              <span className="link">Close</span>
            </button>
          </div>

          <div
            ref={stage}
            className={`relative mx-[max(clamp(18px,5.6vw,24px),env(safe-area-inset-left))] flex-1 overflow-hidden select-none md:mx-10 xl:mx-[60px] ${zoom ? (panning ? "cursor-grabbing" : "cursor-grab") : ""}`}
            style={{ touchAction: zoom ? "none" : "pan-y" }}
            onPointerDown={(e) => {
              if (e.pointerType === "mouse" && e.button !== 0) return;
              gesture.current = { x: e.clientX, y: e.clientY, ox: zoom?.x ?? 50, oy: zoom?.y ?? 50 };
              if (zoom) {
                e.currentTarget.setPointerCapture(e.pointerId);
                setPanning(true);
              }
            }}
            onPointerMove={(e) => {
              const g = gesture.current;
              if (!g || !zoom || !stage.current) return;
              const r = stage.current.getBoundingClientRect();
              setZoom({
                x: clamp(g.ox - ((e.clientX - g.x) / ((factor - 1) * r.width)) * 100),
                y: clamp(g.oy - ((e.clientY - g.y) / ((factor - 1) * r.height)) * 100),
              });
            }}
            onPointerUp={(e) => {
              const g = gesture.current;
              gesture.current = null;
              setPanning(false);
              if (!g) return;
              const dx = e.clientX - g.x;
              const dy = e.clientY - g.y;
              if (!zoom && Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy)) return go(dx < 0 ? 1 : -1);
              if (Math.abs(dx) > 10 || Math.abs(dy) > 10) return;
              if ((e.target as HTMLElement).closest("[data-zone]")) return;
              // Double-tap / double-click to zoom in at that point, or back out.
              const now = Date.now();
              const last = lastTap.current;
              if (last && now - last.t < 320 && Math.abs(last.x - e.clientX) < 30 && Math.abs(last.y - e.clientY) < 30) {
                lastTap.current = null;
                setZoom((z) => (z ? null : pointAt(e.clientX, e.clientY)));
              } else {
                lastTap.current = { t: now, x: e.clientX, y: e.clientY };
              }
            }}
            onPointerCancel={() => {
              gesture.current = null;
              setPanning(false);
            }}
          >
            <AnimatePresence initial={false} mode="popLayout">
              <motion.div
                key={image.key}
                className="absolute inset-0"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.3 }}
              >
                <div
                  className="absolute inset-0"
                  style={{
                    transform: zoom ? `scale(${factor})` : "none",
                    transformOrigin: zoom ? `${zoom.x}% ${zoom.y}%` : "50% 50%",
                    transition: panning ? "none" : "transform 0.45s cubic-bezier(0.22, 1, 0.36, 1)",
                  }}
                >
                  <Img
                    src={image.url}
                    alt={image.alt || `${title} — image ${index + 1}`}
                    fill
                    sizes={zoom ? (image.layout === "drawing" ? "450vw" : "240vw") : "100vw"}
                    quality={85}
                    veil="paper"
                    className="object-contain"
                    draggable={false}
                  />
                </div>
              </motion.div>
            </AnimatePresence>
            {total > 1 && !zoom && (
              <>
                <button
                  type="button"
                  data-zone
                  aria-label="Previous image"
                  tabIndex={-1}
                  className="absolute inset-y-0 left-0 hidden w-1/3 cursor-w-resize md:block"
                  onClick={() => go(-1)}
                />
                <button
                  type="button"
                  data-zone
                  aria-label="Next image"
                  tabIndex={-1}
                  className="absolute inset-y-0 right-0 hidden w-1/3 cursor-e-resize md:block"
                  onClick={() => go(1)}
                />
              </>
            )}
          </div>

          {/* Phones: everything within thumb reach. */}
          <div className="frame flex items-center justify-between py-1.5 text-[14px] md:hidden">
            <span className="flex items-center gap-6">
              <button ref={closeMobileRef} type="button" onClick={close} className={btn}>
                Close
              </button>
              <button type="button" onClick={toggleZoom} className={`${btn} text-mute`} aria-pressed={!!zoom}>
                {zoomLabel}
              </button>
            </span>
            {total > 1 && (
              <span className="-mr-3 flex">
                <button type="button" aria-label="Previous image" onClick={() => go(-1)} className="grid h-11 w-11 place-items-center text-[18px]">
                  ←
                </button>
                <button type="button" aria-label="Next image" onClick={() => go(1)} className="grid h-11 w-11 place-items-center text-[18px]">
                  →
                </button>
              </span>
            )}
          </div>

          <div className="frame meta hidden items-center justify-between py-5 md:flex md:py-7">
            {total > 1 ? (
              <button type="button" onClick={() => go(-1)} className="link">
                Previous
              </button>
            ) : (
              <span />
            )}
            <span className="max-w-[50%] truncate text-mute">{image.alt || title}</span>
            {total > 1 ? (
              <button type="button" onClick={() => go(1)} className="link">
                Next
              </button>
            ) : (
              <span />
            )}
          </div>

          <div aria-hidden className="hidden">
            {neighbours.map((n) => (
              <Img key={n.key} src={n.url} alt="" width={n.width || 1600} height={n.height || 1000} sizes="100vw" quality={85} loading="eager" />
            ))}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
