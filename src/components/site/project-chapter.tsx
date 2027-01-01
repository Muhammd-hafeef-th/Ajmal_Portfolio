import Link from "next/link";
import type { CSSProperties } from "react";
import { placeYear } from "@/lib/format";
import type { ShowcaseProject } from "@/lib/types";
import { ArtImage } from "./art-image";
import { ArrowUpRight } from "./icons";

/**
 * Homepage project chapters. One underlying 12-column grid, four compositions
 * chosen from each photograph's orientation, so the rhythm changes without
 * looking random:
 *   wide   – a landscape across the full measure (edge to edge on phones)
 *   left   – a portrait on the left, the caption in the space beside it
 *   right  – the same, mirrored
 *   offset – a landscape set to the right, the caption opposite, under a rule
 */
export type ChapterVariant = "wide" | "left" | "right" | "offset";

const ratio = (w: number, h: number, fallback: number) => (w && h ? w / h : fallback);
const clampTo = (n: number, min: number, max: number) => Math.min(max, Math.max(min, n));

export function chapterVariants(items: ShowcaseProject[]): ChapterVariant[] {
  let portraits = 0;
  let landscapes = 0;
  return items.map((item, i) => {
    const r = ratio(item.image.width, item.image.height, 1.5);
    if (r < 0.95) return i === 0 || portraits++ % 2 === 1 ? "left" : "right";
    if (i === 0) {
      landscapes++;
      return "wide";
    }
    return landscapes++ % 2 === 1 ? "offset" : "wide";
  });
}

const pad2 = (n: number) => String(n).padStart(2, "0");

function Meta({
  project,
  number,
  total,
  row = false,
  titleId,
}: {
  project: ShowcaseProject;
  number: number;
  total: number;
  row?: boolean;
  titleId?: string;
}) {
  const meta = placeYear(project.location, project.year);
  if (row) {
    // Wide chapters on larger screens: number · title · place · arrow on one line.
    return (
      <div className="hidden items-baseline lg:grid lg:grid-cols-12 lg:gap-x-(--gap)">
        <p className="meta col-span-2 tabular-nums text-mute transition-colors duration-500 group-hover:text-ink">
          {pad2(number)} / {pad2(total)}
        </p>
        <h3 id={titleId} className="chapter-title col-span-6">
          {project.title}
        </h3>
        <p className="col-span-3 text-[14px] text-mute">{meta}</p>
        <span className="col-span-1 flex justify-end">
          <ArrowUpRight size={18} className="transition-transform duration-500 ease-calm group-hover:-translate-y-1 group-hover:translate-x-1" />
        </span>
      </div>
    );
  }
  return (
    <div>
      <p className="meta tabular-nums text-mute transition-colors duration-500 group-hover:text-ink">
        {pad2(number)} / {pad2(total)}
      </p>
      <h3 id={titleId} className="chapter-title mt-2 md:mt-4">
        {project.title}
      </h3>
      <div className="mt-2 flex items-baseline justify-between gap-4 md:mt-4">
        <p className="text-[14px] leading-snug text-mute">{meta}</p>
        <ArrowUpRight
          size={16}
          className="shrink-0 transition-transform duration-500 ease-calm group-hover:-translate-y-1 group-hover:translate-x-1 md:hidden"
        />
      </div>
      <span className="mt-6 hidden items-center gap-2.5 text-[14px] md:inline-flex">
        <span className="link">View project</span>
        <ArrowUpRight size={13} className="transition-transform duration-500 ease-calm group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
      </span>
    </div>
  );
}

export function ProjectChapter({
  project,
  variant,
  number,
  total,
  preload = false,
}: {
  project: ShowcaseProject;
  variant: ChapterVariant;
  number: number;
  total: number;
  preload?: boolean;
}) {
  const { image, mobile } = project;
  const phoneSource = mobile ?? image;
  const natural = ratio(image.width, image.height, 1.5);
  const phoneNatural = ratio(phoneSource.width, phoneSource.height, natural);

  // Frame proportions: natural where possible, held within calm limits.
  const ar =
    variant === "wide"
      ? { d: natural >= 1.7 ? clampTo(natural, 1.7, 2.1) : 16 / 9, m: clampTo(phoneNatural, 0.8, 1.6) }
      : variant === "offset"
        ? { d: clampTo(natural, 1.3, 1.6), m: clampTo(phoneNatural, 1.2, 1.5) }
        : { d: clampTo(natural, 0.72, 1), m: clampTo(phoneNatural, 0.72, 0.9) };
  const frameStyle = { "--ar-d": ar.d, "--ar-m": ar.m } as CSSProperties;
  const frame = "relative aspect-(--ar-m) bg-soft md:aspect-(--ar-d)";

  const sizes =
    variant === "wide"
      ? "(min-width: 1680px) 1560px, 100vw"
      : variant === "offset"
        ? "(min-width: 1680px) 1160px, (min-width: 768px) 74vw, 100vw"
        : "(min-width: 1680px) 900px, (min-width: 768px) 56vw, 84vw";

  const img = <ArtImage image={image} mobile={mobile} sizes={sizes} preload={preload} />;
  const titleId = `chapter-${project.id}`;
  const link = "group block outline-offset-4";
  // `md:grid` is needed with md-grid-12: the `block` utility would otherwise win over the component class.
  const gridLink = `${link} pad-phone md-grid-12 md:grid`;

  if (variant === "wide") {
    return (
      <article className="frame-wide">
        <Link href={project.href} aria-labelledby={titleId} className={link}>
          <div className={frame} style={frameStyle}>
            {img}
          </div>
          <div className="pad-phone mt-4 md:mt-6">
            <div className="lg:hidden">
              <Meta project={project} number={number} total={total} titleId={titleId} />
            </div>
            <Meta project={project} number={number} total={total} row />
          </div>
        </Link>
      </article>
    );
  }

  if (variant === "offset") {
    return (
      <article className="frame-wide">
        <Link href={project.href} aria-labelledby={titleId} className={gridLink}>
          <div className="md:col-span-8 md:col-start-5 md:row-start-1 lg:col-span-9 lg:col-start-4">
            <div className={frame} style={frameStyle}>
              {img}
            </div>
          </div>
          <div className="mt-4 border-t border-line pt-3 md:col-span-4 md:col-start-1 md:row-start-1 md:mt-0 md:self-start md:pt-5 lg:col-span-3">
            <Meta project={project} number={number} total={total} titleId={titleId} />
          </div>
        </Link>
      </article>
    );
  }

  const left = variant === "left";
  return (
    <article className="frame-wide">
      <Link href={project.href} aria-labelledby={titleId} className={gridLink}>
        <div className={`md:row-start-1 ${left ? "md:col-span-7 md:col-start-1" : "md:col-span-7 md:col-start-6"}`}>
          <div className={`w-[84%] md:w-full ${left ? "" : "ml-auto"}`}>
            <div className={frame} style={frameStyle}>
              {img}
            </div>
          </div>
        </div>
        <div
          className={`mt-4 md:row-start-1 md:mt-0 md:self-end ${left ? "md:col-span-4 md:col-start-9" : "ml-[16%] md:col-span-4 md:col-start-1 md:ml-0"}`}
        >
          <Meta project={project} number={number} total={total} titleId={titleId} />
        </div>
      </Link>
    </article>
  );
}
