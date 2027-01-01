import Link from "next/link";
import type { ReactNode } from "react";
import { ArrowUpRight } from "./icons";

/**
 * The small two-sided caption row used throughout the reference
 * ("Creative Presentation ......... 09 Jan, 2026").
 */
export function LabelRow({
  left,
  right,
  className = "",
}: {
  left: ReactNode;
  right?: ReactNode;
  className?: string;
}) {
  return (
    <div className={`meta flex items-baseline justify-between gap-6 ${className}`}>
      <span>{left}</span>
      {right && <span className="text-right">{right}</span>}
    </div>
  );
}

export function ArrowLink({
  href,
  children,
  className = "",
  external = false,
}: {
  href: string;
  children: ReactNode;
  className?: string;
  external?: boolean;
}) {
  const content = (
    <>
      <span className="link">{children}</span>
      <span aria-hidden className="ml-1 inline-block transition-transform duration-500 ease-calm group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
        <ArrowUpRight size={11} />
      </span>
    </>
  );
  const cls = `group inline-flex items-baseline text-[14px] ${className}`;
  if (external || href.startsWith("http") || href.endsWith(".pdf")) {
    return (
      <a href={href} className={cls} target="_blank" rel="noopener noreferrer">
        {content}
      </a>
    );
  }
  return (
    <Link href={href} className={cls}>
      {content}
    </Link>
  );
}
