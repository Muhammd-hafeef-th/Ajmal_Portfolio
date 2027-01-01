/** Thin directional arrows drawn to match the 1px rules of the layout. */

export function ArrowDown({ className = "" }: { className?: string }) {
  return (
    <svg viewBox="0 0 12 18" width="12" height="18" fill="none" aria-hidden className={className}>
      <path d="M6 1v15.5M1.5 12 6 16.5 10.5 12" stroke="currentColor" strokeWidth="1.15" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

/** A thin outlined play mark: a 1px circle with an open triangle. */
export function PlayMark({ className = "", size = 64 }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 64 64" width={size} height={size} fill="none" aria-hidden className={className}>
      <circle cx="32" cy="32" r="31" stroke="currentColor" strokeWidth="1" vectorEffect="non-scaling-stroke" />
      <path d="M27 23.5v17L40.5 32 27 23.5Z" stroke="currentColor" strokeWidth="1" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}

export function ArrowUpRight({ className = "", size = 14 }: { className?: string; size?: number }) {
  return (
    <svg viewBox="0 0 14 14" width={size} height={size} fill="none" aria-hidden className={className}>
      <path d="M2 12 12 2M4.5 2H12v7.5" stroke="currentColor" strokeWidth="1.15" vectorEffect="non-scaling-stroke" />
    </svg>
  );
}
