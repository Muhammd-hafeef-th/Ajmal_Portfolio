"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useRef } from "react";

/**
 * Admin page-transition feedback: a thin black bar at the top of the screen
 * while the next admin page loads. One listener covers every link; programmatic
 * navigation goes through useAdminRouter; back/forward through popstate.
 */

const SHOW_AFTER_MS = 120; // instant transitions finish before the bar appears
const GIVE_UP_MS = 12_000; // never leave the bar stuck (e.g. a redirect back to this page)

let pending: string | null = null;
const listeners = new Set<(target: string | null) => void>();
function emit(target: string | null) {
  pending = target;
  listeners.forEach((l) => l(target));
}

const here = () => location.pathname + location.search;

/** Call when an admin navigation starts; ignored for the page already shown. */
export function startNavigation(href: string) {
  const url = new URL(href, location.href);
  const target = url.pathname + url.search;
  if (url.origin !== location.origin || target === here()) return;
  emit(target);
}

/** useRouter, with push/replace reporting to the progress bar. */
export function useAdminRouter() {
  const router = useRouter();
  return useMemo<ReturnType<typeof useRouter>>(
    () => ({
      ...router,
      push: (href, options) => {
        startNavigation(href);
        router.push(href, options);
      },
      replace: (href, options) => {
        startNavigation(href);
        router.replace(href, options);
      },
    }),
    [router],
  );
}

function Bar() {
  const pathname = usePathname();
  const search = useSearchParams().toString();
  const key = pathname + (search ? `?${search}` : "");
  const keyRef = useRef(key);
  const barRef = useRef<HTMLDivElement>(null);

  // Drive the bar imperatively: no re-renders of the admin page while loading.
  useEffect(() => {
    let showTimer: ReturnType<typeof setTimeout> | undefined;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    let anim: Animation | null = null;
    let visible = false;

    const onChange = (target: string | null) => {
      const el = barRef.current;
      if (!el) return;
      clearTimeout(giveUp);
      if (target) {
        giveUp = setTimeout(() => emit(null), GIVE_UP_MS);
        if (visible || showTimer) return; // a newer navigation replaces the pending one
        showTimer = setTimeout(() => {
          showTimer = undefined;
          visible = true;
          anim?.cancel();
          anim = el.animate(
            [
              { transform: "scaleX(0.08)", opacity: 1 },
              { transform: "scaleX(0.9)", opacity: 1 },
            ],
            { duration: 10_000, easing: "cubic-bezier(0.1, 0.7, 0.2, 1)", fill: "forwards" },
          );
        }, SHOW_AFTER_MS);
        return;
      }
      clearTimeout(showTimer);
      showTimer = undefined;
      if (!visible) return;
      visible = false;
      const from = getComputedStyle(el).transform;
      anim?.cancel();
      anim = el.animate(
        [
          { transform: from, opacity: 1 },
          { transform: "scaleX(1)", opacity: 1, offset: 0.45 },
          { transform: "scaleX(1)", opacity: 0 },
        ],
        { duration: 450, easing: "ease-out", fill: "forwards" },
      );
    };
    listeners.add(onChange);

    // Every same-tab link to another admin page, whatever element it sits in.
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = (e.target as Element | null)?.closest?.("a[href]");
      if (!(a instanceof HTMLAnchorElement) || a.hasAttribute("download")) return;
      if (a.target && a.target !== "_self") return;
      const url = new URL(a.href, location.href);
      if (url.origin !== location.origin || !url.pathname.startsWith("/admin")) return;
      const target = url.pathname + url.search;
      if (target === pending) {
        e.preventDefault(); // already on its way: ignore repeated clicks (Link honours this)
        return;
      }
      startNavigation(a.href);
    };
    // Browser back / forward: the address changes before the page is rendered.
    const onPop = () => {
      if (here() !== keyRef.current) emit(here());
    };
    document.addEventListener("click", onClick, true);
    window.addEventListener("popstate", onPop);
    return () => {
      listeners.delete(onChange);
      document.removeEventListener("click", onClick, true);
      window.removeEventListener("popstate", onPop);
      clearTimeout(showTimer);
      clearTimeout(giveUp);
      anim?.cancel();
      pending = null;
    };
  }, []);

  // The new page has rendered.
  useEffect(() => {
    if (key === keyRef.current) return;
    keyRef.current = key;
    emit(null);
  }, [key]);

  return (
    <div aria-hidden data-nav-progress className="pointer-events-none fixed inset-x-0 top-0 z-[200] h-[2px]">
      <div ref={barRef} className="h-full origin-left bg-ink opacity-0" />
    </div>
  );
}

export function NavProgress() {
  return (
    <Suspense fallback={null}>
      <Bar />
    </Suspense>
  );
}
