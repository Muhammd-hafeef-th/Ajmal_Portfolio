"use client";

import { usePathname } from "next/navigation";
import type { ReactNode } from "react";

/** Renders nothing on the given path (e.g. the footer's contact block on /contact). */
export function HideOn({ path, children }: { path: string; children: ReactNode }) {
  return usePathname() === path ? null : <>{children}</>;
}

export function BackToTop({ className = "" }: { className?: string }) {
  return (
    <button
      type="button"
      className={`group inline-flex h-11 items-center gap-1.5 ${className}`}
      onClick={() => {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
        document.getElementById("top")?.focus({ preventScroll: true });
      }}
    >
      <span className="link">Back to top</span>
      <span aria-hidden className="inline-block transition-transform duration-500 ease-calm group-hover:-translate-y-0.5">
        ↑
      </span>
    </button>
  );
}
