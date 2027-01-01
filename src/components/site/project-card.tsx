import Link from "next/link";
import type { CSSProperties } from "react";
import { Img } from "@/components/ui/img";
import { placeYear } from "@/lib/format";
import type { ProjectSummary } from "@/lib/types";
import { ArrowUpRight } from "./icons";
import { Reveal } from "./reveal";

/**
 * A project in the archive, in the same language as the homepage chapters:
 * a number, the photograph, the title, the place and a thin arrow.
 *
 * Phones get a restrained three-step rhythm (edge to edge, inset, framed under
 * a rule); larger screens place the card on the 12-column grid set by the list.
 */
export type CardRhythm = "bleed" | "inset" | "framed";

const pad2 = (n: number) => String(n).padStart(2, "0");

export function ProjectCard({
  project,
  number,
  total,
  rhythm = "framed",
  ratio,
  sizes,
  preload = false,
  className = "",
}: {
  project: ProjectSummary;
  number: number;
  total: number;
  rhythm?: CardRhythm;
  /** Frame proportion from tablets up, e.g. 4 / 3. */
  ratio: number;
  sizes: string;
  preload?: boolean;
  className?: string;
}) {
  const meta = placeYear(project.location, project.year);
  const c = project.cover;
  const natural = c?.width && c?.height ? c.width / c.height : 1.5;
  // Phones keep the photograph's own proportions within calm limits.
  const phone = rhythm === "inset" ? Math.min(0.9, Math.max(0.75, natural)) : Math.min(1.5, Math.max(0.8, natural));
  const style = { "--ar-d": ratio, "--ar-m": phone } as CSSProperties;
  const titleId = `card-${project.id}`;

  return (
    <Reveal as="li" className={className}>
      <Link href={`/projects/${project.slug}`} aria-labelledby={titleId} className="group block">
        <div className={rhythm === "bleed" ? "" : "pad-phone"}>
          <div className={rhythm === "inset" ? "ml-auto w-[84%] md:w-full" : ""}>
            <div className="relative aspect-(--ar-m) overflow-hidden bg-soft md:aspect-(--ar-d)" style={style}>
              {c && (
                <Img
                  src={c.url}
                  alt={c.alt || project.title}
                  fill
                  sizes={sizes}
                  preload={preload}
                  className="object-cover transition-transform duration-[1600ms] ease-calm group-hover:scale-[1.03]"
                />
              )}
            </div>
          </div>
        </div>
        <div
          className={`pad-phone mt-4 md:mt-5 ${rhythm === "inset" ? "ml-[16%] md:ml-0" : ""} ${rhythm === "framed" ? "md:border-0" : ""}`}
        >
          <div className={rhythm === "framed" ? "border-t border-line pt-3 md:border-0 md:pt-0" : ""}>
            <div className="flex items-baseline justify-between gap-4">
              <p className="meta tabular-nums text-mute transition-colors duration-500 group-hover:text-ink">
                {pad2(number)} / {pad2(total)}
              </p>
              {project.category && <p className="meta hidden text-mute md:block">{project.category}</p>}
            </div>
            <h2 id={titleId} className="mt-2 text-[24px] leading-[1.05] font-medium tracking-[-0.03em] md:text-[clamp(22px,1.9vw,30px)]">
              {project.title}
            </h2>
            <div className="mt-2 flex items-baseline justify-between gap-4">
              <p className="text-[14px] leading-snug text-mute">{meta}</p>
              <ArrowUpRight
                size={15}
                className="shrink-0 transition-transform duration-500 ease-calm group-hover:-translate-y-1 group-hover:translate-x-1"
              />
            </div>
          </div>
        </div>
      </Link>
    </Reveal>
  );
}
