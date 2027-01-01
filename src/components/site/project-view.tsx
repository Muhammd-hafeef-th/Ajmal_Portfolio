import Link from "next/link";
import { Img } from "@/components/ui/img";
import { coverOf } from "@/lib/serialize";
import { placeYear } from "@/lib/format";
import type { Project, ProjectSummary } from "@/lib/types";
import { LabelRow } from "./bits";
import { ArrowUpRight } from "./icons";
import { ProjectGallery } from "./project-gallery";
import { Reveal } from "./reveal";

export function ProjectView({ project, next }: { project: Project; next: ProjectSummary | null }) {
  const cover = coverOf(project);
  const images = cover ? [cover, ...project.images.filter((i) => i.key !== cover.key)] : [];

  const facts = [
    ["Location", project.location],
    ["Category", project.category?.name ?? ""],
    ["Year", project.year],
    ["Area", project.area],
    ["Role", project.role],
    ["Credits", project.credits],
  ].filter(([, v]) => v);

  return (
    <article>
      <header className="frame pt-3 md:pt-8">
        <LabelRow
          left={
            <Link href="/projects" className="-my-2 inline-block py-2">
              <span aria-hidden className="md:hidden">← </span>
              <span className="link">Projects</span>
            </Link>
          }
          right={placeYear(project.category?.name, project.year)}
          className="animate-[fade_0.9s_var(--ease-calm)_both]"
        />
        <h1 className="heading mt-5 max-w-[16ch] animate-[rise_1.1s_var(--ease-calm)_both] text-[clamp(40px,11.5vw,64px)] md:mt-10 md:text-[7.4vw] min-[1680px]:text-[124px]">
          {project.title}
        </h1>
        {project.isDemo && (
          <p className="meta mt-4 max-w-[60ch] animate-[fade_1s_var(--ease-calm)_0.2s_both] text-mute md:mt-6">
            Demonstration concept — sample photography and an illustrative plan, shown for design review. Not a
            completed client project.
          </p>
        )}

        {(facts.length > 0 || project.description) && (
          <div className="grid-12 mt-9 gap-y-9 animate-[fade_1.2s_var(--ease-calm)_0.2s_both] md:mt-20 md:gap-y-12">
            {facts.length > 0 && (
              <dl className="meta col-span-12 md:col-span-5 lg:col-span-4">
                {facts.map(([label, value]) => (
                  <div key={label} className="flex justify-between gap-6 border-t border-line py-2.5 last:border-b">
                    <dt className="text-mute">{label}</dt>
                    <dd className="text-right">{value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {project.description && (
              <div className="col-span-12 max-w-[60ch] md:col-span-6 md:col-start-7 lg:col-span-5 lg:col-start-7">
                <p className="meta mb-3 text-mute md:mb-4">Concept</p>
                <div className="whitespace-pre-line text-[16px] leading-[1.6] md:text-[15px] md:leading-[1.65]">
                  {project.description}
                </div>
              </div>
            )}
          </div>
        )}
      </header>

      {images.length > 0 && <ProjectGallery images={images} title={project.title} />}

      {next && (
        <section className="frame mt-20 md:mt-48" aria-label="Next project">
          <LabelRow
            left="Next project"
            right={
              <Link href="/projects" className="-my-2 inline-block py-2">
                <span className="link">All projects</span>
              </Link>
            }
            className="border-t border-line pt-4 md:border-0 md:pt-0"
          />
          <Reveal className="mt-5 md:mt-8">
            <Link href={`/projects/${next.slug}`} className="group block">
              <div className="relative aspect-[3/2] overflow-hidden bg-soft md:aspect-[16/9]">
                {next.cover && (
                  <Img
                    src={next.cover.url}
                    alt={next.cover.alt || next.title}
                    fill
                    sizes="(min-width: 1680px) 1560px, 100vw"
                    className="object-cover transition-transform duration-[1600ms] ease-calm group-hover:scale-[1.02]"
                  />
                )}
              </div>
              <div className="mt-4 flex flex-col gap-1.5 md:mt-7 md:flex-row md:items-baseline md:justify-between">
                <h2 className="heading text-[clamp(32px,9vw,48px)] md:text-[4.6vw] min-[1680px]:text-[78px]">
                  {next.title}{" "}
                  <ArrowUpRight
                    size={28}
                    className="inline-block align-[0.08em] transition-transform duration-500 ease-calm group-hover:-translate-y-1 group-hover:translate-x-1 md:size-[0.5em]"
                  />
                </h2>
                <p className="meta text-mute">{placeYear(next.location, next.year)}</p>
              </div>
            </Link>
          </Reveal>
        </section>
      )}
    </article>
  );
}
