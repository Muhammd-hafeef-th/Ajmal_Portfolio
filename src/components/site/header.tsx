"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Img } from "@/components/ui/img";
import { telHref } from "@/lib/format";
import { lockScroll } from "@/lib/scroll-lock";
import type { Asset } from "@/lib/types";

const NAV = [
  { href: "/projects", label: "Projects" },
  { href: "/about", label: "About" },
  { href: "/contact", label: "Contact" },
];

const EASE = [0.22, 1, 0.36, 1] as const;

/** Two thin lines that turn into a cross. */
function MenuIcon({ open }: { open: boolean }) {
  return (
    <span aria-hidden className="relative block h-[9px] w-[18px]">
      <span
        className={`absolute left-0 h-px w-full bg-current transition-transform duration-500 ease-calm ${open ? "top-1 rotate-45" : "top-0"}`}
      />
      <span
        className={`absolute left-0 h-px w-full bg-current transition-transform duration-500 ease-calm ${open ? "top-1 -rotate-45" : "top-2"}`}
      />
    </span>
  );
}

export function Header({
  wordmark,
  logo,
  email,
  phone,
  location = "",
}: {
  wordmark: string;
  logo: Asset | null;
  email: string;
  phone: string;
  location?: string;
}) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);

  // Close the menu after navigating.
  const [lastPath, setLastPath] = useState(pathname);
  if (lastPath !== pathname) {
    setLastPath(pathname);
    setOpen(false);
  }

  useEffect(() => {
    if (!open) return;
    const unlock = lockScroll();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return setOpen(false);
      if (e.key !== "Tab" || !panel.current) return;
      // Keep keyboard focus inside the menu.
      const items = [...panel.current.querySelectorAll<HTMLElement>("a[href], button")];
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    };
    window.addEventListener("keydown", onKey);
    const button = toggle.current;
    return () => {
      unlock();
      window.removeEventListener("keydown", onKey);
      button?.focus({ preventScroll: true });
    };
  }, [open]);

  const isActive = (href: string) => pathname === href || pathname.startsWith(`${href}/`);

  const mark = logo ? (
    <Img
      src={logo.url}
      alt={wordmark}
      width={logo.width || 160}
      height={logo.height || 32}
      className="h-5 w-auto"
      preload
    />
  ) : (
    <span className="text-[13px] font-medium tracking-[0.12em]">{wordmark}</span>
  );

  // Fixed heights, matching --header-h, so the homepage opening fills exactly one screen.
  const bar = "frame flex h-16 items-center justify-between md:h-20 [@media(min-width:768px)_and_(max-height:560px)]:h-16";

  return (
    <header className="relative z-40 animate-[fade_0.7s_var(--ease-calm)_both]">
      <div className={bar}>
        <Link href="/" aria-label={`${wordmark} — home`} className="-my-3 py-3 leading-none">
          {mark}
        </Link>

        <nav aria-label="Main" className="hidden md:block">
          <ul className="flex items-center gap-9 text-[13px] leading-none">
            {NAV.map((item) => (
              <li key={item.href}>
                <Link href={item.href} className="link" aria-current={isActive(item.href) ? "page" : undefined}>
                  {item.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>

        <button
          ref={toggle}
          type="button"
          className="-mr-2 flex h-11 items-center gap-2.5 px-2 text-[14px] leading-none md:hidden"
          aria-expanded={open}
          aria-controls="mobile-menu"
          onClick={() => setOpen(true)}
        >
          Menu
          <MenuIcon open={false} />
        </button>
      </div>

      <AnimatePresence>
        {open && (
          <motion.div
            ref={panel}
            id="mobile-menu"
            role="dialog"
            aria-modal="true"
            aria-label="Menu"
            className="fixed inset-0 z-50 flex flex-col overflow-y-auto overscroll-contain bg-paper pt-[env(safe-area-inset-top)] md:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: 0.25 } }}
            transition={{ duration: 0.3, ease: EASE }}
          >
            <div className={bar}>
              <Link href="/" className="-my-3 py-3 leading-none" onClick={() => setOpen(false)}>
                {mark}
              </Link>
              <button
                type="button"
                className="-mr-2 flex h-11 items-center gap-2.5 px-2 text-[14px] leading-none"
                onClick={() => setOpen(false)}
                autoFocus
              >
                Close
                <MenuIcon open />
              </button>
            </div>

            <nav aria-label="Mobile" className="frame mt-[12svh] flex-1">
              <ul className="border-t border-line">
                {NAV.map((item, i) => (
                  <motion.li
                    key={item.href}
                    className="border-b border-line"
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: 0.05 * i + 0.04, duration: 0.5, ease: EASE }}
                  >
                    <Link
                      href={item.href}
                      aria-current={isActive(item.href) ? "page" : undefined}
                      onClick={() => setOpen(false)}
                      className="flex items-baseline gap-5 py-4"
                    >
                      <span className="meta w-6 text-mute">{String(i + 1).padStart(2, "0")}</span>
                      <span className="heading text-[clamp(38px,11vw,48px)]">{item.label}</span>
                      {isActive(item.href) && <span className="meta ml-auto text-mute">Current</span>}
                    </Link>
                  </motion.li>
                ))}
              </ul>
            </nav>

            <motion.div
              className="frame space-y-1 pt-12 pb-[max(32px,env(safe-area-inset-bottom))] text-[15px]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.2, duration: 0.5 }}
            >
              {email && (
                <a href={`mailto:${email}`} className="block py-1 [overflow-wrap:anywhere]">
                  {email}
                </a>
              )}
              {phone && (
                <a href={telHref(phone)} className="block py-1">
                  {phone}
                </a>
              )}
              {location && <p className="meta pt-2 text-mute">{location}</p>}
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </header>
  );
}
