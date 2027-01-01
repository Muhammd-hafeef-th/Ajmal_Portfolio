import type { Metadata } from "next";
import Link from "next/link";
import { LabelRow } from "@/components/site/bits";
import { ProjectCard } from "@/components/site/project-card";
import { getCategoriesInUse, getPublishedProjects, PAGE_SIZE } from "@/lib/data";

export const metadata: Metadata = {
  title: "Projects",
  description: "Residential, commercial and hospitality interiors and 3D visualisation.",
  alternates: { canonical: "/projects" },
};

function href(category: string | null, page?: number) {
  const params = new URLSearchParams();
  if (category) params.set("category", category);
  if (page && page > 1) params.set("page", String(page));
  const qs = params.toString();
  return qs ? `/projects?${qs}` : "/projects";
}

export default async function ProjectsPage({ searchParams }: PageProps<"/projects">) {
  const sp = await searchParams;
  const category = typeof sp.category === "string" && /^[a-z0-9-]{1,120}$/.test(sp.category) ? sp.category : null;
  const page = Math.min(100, Math.max(1, Number.parseInt(String(sp.page ?? "1"), 10) || 1));

  // Pages are cumulative (?page=3 shows the first 36 projects), so returning
  // from a project restores both the list and the scroll position.
  const [{ items, total }, categories] = await Promise.all([
    getPublishedProjects(category, page * PAGE_SIZE),
    getCategoriesInUse(),
  ]);

  return (
    <>
      <section className="frame pt-3 md:pt-8">
        <LabelRow left="Selected and recent work" right={`${total} ${total === 1 ? "project" : "projects"}`} />
        <h1 className="display mt-3 text-[clamp(56px,19vw,96px)] md:mt-6 md:text-[10.4vw] min-[1680px]:text-[174px]">Projects</h1>

        {categories.length > 0 && (
          <nav aria-label="Filter by category" className="mt-7 md:mt-16">
            <ul className="-my-2 flex flex-wrap gap-x-6 text-[15px] md:my-0 md:gap-x-7 md:gap-y-2 md:text-[14px]">
              {[{ slug: null, name: "All" }, ...categories].map((c) => {
                const active = c.slug === category;
                return (
                  <li key={c.slug ?? "all"} className="py-2 md:py-0">
                    <Link
                      href={href(c.slug)}
                      scroll={false}
                      data-active={active}
                      aria-current={active ? "page" : undefined}
                      className={`link transition-colors duration-300 ${active ? "text-ink" : "text-mute hover:text-ink"}`}
                    >
                      {c.name}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </nav>
        )}
      </section>

      <section className="mt-10 md:mt-16" aria-label="Projects">
        {items.length === 0 ? (
          <p className="frame py-24 text-mute">No projects to show yet.</p>
        ) : (
          <ul className="frame-wide md-grid-12 items-end space-y-16 md:space-y-0 md:gap-y-32">
            {items.map((p, i) => {
              // Larger screens: pairs that alternate a wide 4:3 and a narrow 4:5, bottom-aligned.
              const pairOdd = Math.floor(i / 2) % 2 === 1;
              // A last project without a partner is always shown wide, so no half row is left empty.
              const alone = i === items.length - 1 && i % 2 === 0;
              const wide = alone || (i % 2 === 0) !== pairOdd;
              const place = wide
                ? pairOdd
                  ? "md:col-span-7 md:col-start-6"
                  : "md:col-span-7"
                : pairOdd
                  ? "md:col-span-4 md:col-start-1"
                  : "md:col-span-4 md:col-start-9";
              return (
                <ProjectCard
                  key={p.id}
                  project={p}
                  number={i + 1}
                  total={total}
                  rhythm={(["bleed", "inset", "framed"] as const)[i % 3]}
                  ratio={wide ? 4 / 3 : 4 / 5}
                  preload={i < 2}
                  className={place}
                  sizes={wide ? "(min-width: 1680px) 900px, (min-width: 768px) 58vw, 100vw" : "(min-width: 1680px) 520px, (min-width: 768px) 34vw, 84vw"}
                />
              );
            })}
          </ul>
        )}

        {items.length < total && (
          <div className="frame mt-14 flex justify-center md:mt-28">
            <Link href={href(category, page + 1)} scroll={false} className="py-3 text-[15px] md:text-[14px]">
              <span className="link-static">Load more projects</span>
            </Link>
          </div>
        )}
      </section>
    </>
  );
}
