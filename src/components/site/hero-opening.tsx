"use client";

import type { CSSProperties } from "react";
import { useRef } from "react";
import { motion, useReducedMotion, useScroll, useTransform } from "motion/react";
import { lineWidthEm } from "@/lib/type-metrics";
import type { HeroLayout } from "@/lib/types";
import { ArrowDown } from "./icons";

const TRACKING = -0.045;
/** Share of the line width the stepped second line is indented by (phones / larger screens). */
const STEP_PHONE = 0.2;
const STEP_WIDE = 0.35; // the indent itself is one third of the grid, a little less than this
/** Space the drawing needs beside the first line, in em of the heading. */
const DRAWING_EM = 1.3;

/**
 * Font size as a share of the available width (100cqw), so the longest line
 * fills the measure exactly. Computed from the font's real glyph widths.
 */
function fit(lines: string[], stepped: boolean, step: number) {
  let k = Infinity;
  lines.forEach((line, i) => {
    const w = lineWidthEm(line, TRACKING);
    if (w <= 0) return;
    const room = stepped && i === 1 ? 1 - step : 1;
    k = Math.min(k, room / w);
  });
  return Number.isFinite(k) ? k * 0.985 : 0.2;
}

/** An original plan study: a room, a door swing, a window, a table and a dimension line. */
function PlanStudy({ className = "" }: { className?: string }) {
  const s = { vectorEffect: "non-scaling-stroke" as const };
  return (
    <svg viewBox="0 0 240 176" fill="none" stroke="currentColor" strokeWidth="1" className={className} aria-hidden>
      <g className="plan-draw">
        {/* Walls: outer and inner faces, with the door opening at the bottom right. */}
        <path pathLength={1} {...s} d="M16 16H224V148H168M138 148H16V16" />
        <path pathLength={1} {...s} d="M22 22H218V142H168M138 142H22V22" />
        {/* Window in the top wall. */}
        <path pathLength={1} {...s} d="M64 16v6M128 16v6M64 19H128" />
        {/* Partition with an opening. */}
        <path pathLength={1} {...s} d="M150 22V70M156 22V70M150 70h6M150 104v38M156 104v38M150 104h6" />
        {/* Door leaf and swing. */}
        <path pathLength={1} {...s} d="M168 142V112" />
        <path className="swing" {...s} d="M168 112A30 30 0 0 0 138 142" />
        {/* Table and chairs. */}
        <circle pathLength={1} {...s} cx="86" cy="84" r="17" />
        <path pathLength={1} {...s} d="M80 58h12M80 110h12M60 78v12M112 78v12" />
        {/* Bench along the partition. */}
        <rect pathLength={1} {...s} x="166" y="30" width="44" height="18" />
        {/* Dimension line. */}
        <path pathLength={1} {...s} d="M16 164H224M16 158v10M224 158v10M12 168l8-8M220 168l8-8" />
      </g>
    </svg>
  );
}

export function HeroOpening({
  heading,
  layout,
  name,
  title,
  location,
  exploreLabel,
  drawing,
}: {
  heading: string;
  layout: HeroLayout;
  name: string;
  title: string;
  location: string;
  exploreLabel: string;
  drawing: boolean;
}) {
  const lines = heading
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 4);
  const stepped = layout === "stepped" && lines.length > 1;
  const kPhone = fit(lines, stepped, STEP_PHONE);
  const kWide = fit(lines, stepped, STEP_WIDE);
  // The drawing sits in the space beside the first line, only where it fits.
  const drawingBeside = drawing && (lineWidthEm(lines[0] ?? "", TRACKING) + DRAWING_EM) * kWide <= 1;

  const ref = useRef<HTMLElement>(null);
  const reduce = useReducedMotion();
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end start"] });
  // As the page scrolls, the heading drifts up a little faster than the page.
  const y = useTransform(scrollYProgress, [0, 1], [0, -90]);
  const fade = useTransform(scrollYProgress, [0, 0.85], [1, 0.25]);

  const style = {
    "--k-phone": kPhone,
    "--k-wide": kWide,
    "--rows": lines.length,
    "--step-phone": STEP_PHONE,
  } as CSSProperties;

  const explore = (e: React.MouseEvent<HTMLAnchorElement>) => {
    const target = document.getElementById("work");
    if (!target) return;
    e.preventDefault();
    const smooth = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    target.scrollIntoView({ behavior: smooth ? "smooth" : "auto", block: "start" });
    target.focus({ preventScroll: true });
    history.replaceState(null, "", "#work");
  };

  return (
    <section ref={ref} className="hero-cover frame" style={style} aria-labelledby="hero-heading">
      {/* Phones: the drawing sits just above the heading, forming one title block with it. */}
      <div className="hero-top flex flex-1 items-end justify-end pt-6 pb-7 md:items-start md:p-0">
        {drawing && (
          <figure className="hero-drawing-phone animate-[fade_1.2s_var(--ease-calm)_0.35s_both] md:hidden">
            <PlanStudy className="w-full text-ink/80" />
            <figcaption className="meta mt-2 text-right text-mute">Plan study — n.t.s.</figcaption>
          </figure>
        )}
      </div>

      <motion.div style={reduce ? undefined : { y, opacity: fade }} className="hero-body relative">
        {drawingBeside && (
          <figure className="hero-drawing-wide absolute top-0 right-0 hidden animate-[fade_1.2s_var(--ease-calm)_0.45s_both] md:block">
            <PlanStudy className="h-full w-auto text-ink/80" />
            <figcaption className="meta mt-2 text-right text-mute">Plan study — n.t.s.</figcaption>
          </figure>
        )}
        <h1 id="hero-heading" className="hero-heading">
          {lines.map((line, i) => (
            <span key={i} className={`hero-line ${stepped && i === 1 ? "hero-line-step" : ""}`}>
              <span className="hero-line-inner" style={{ animationDelay: `${0.08 + i * 0.09}s` }}>
                {line.split(/(&)/).map((part, j) =>
                  part === "&" ? (
                    <span key={j} className="font-light">
                      &amp;
                    </span>
                  ) : (
                    part
                  ),
                )}
              </span>
            </span>
          ))}
        </h1>
      </motion.div>

      {/* The imprint line: who, where, and the way in. */}
      <div className="hero-info mt-8 animate-[fade_0.9s_var(--ease-calm)_0.55s_both] border-t border-line pt-4 md:mt-10 md:pt-5">
        <div className="grid-12 items-end gap-y-5">
          <p className="col-span-12 text-[15px] leading-snug md:col-span-4">
            <span className="block font-medium tracking-[-0.01em]">{name}</span>
            {title && <span className="block text-mute">{title}</span>}
          </p>
          {location && (
            <p className="col-span-6 text-[15px] leading-snug md:col-span-4 md:col-start-5">{location}</p>
          )}
          <p className={`col-span-6 flex justify-end md:col-span-4 ${location ? "" : "col-start-7 md:col-start-9"}`}>
            <a
              href="#work"
              onClick={explore}
              className="group -my-3 inline-flex animate-[fade_0.8s_var(--ease-calm)_0.8s_both] items-center gap-3 py-3 text-[15px] leading-none"
            >
              <span className="link">{exploreLabel}</span>
              <ArrowDown className="transition-transform duration-500 ease-calm group-hover:translate-y-1" />
            </a>
          </p>
        </div>
      </div>
    </section>
  );
}
