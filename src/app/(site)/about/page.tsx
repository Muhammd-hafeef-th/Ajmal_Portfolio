import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Img } from "@/components/ui/img";
import { ArrowLink, LabelRow } from "@/components/site/bits";
import { Reveal } from "@/components/site/reveal";
import { getProfile } from "@/lib/data";

export async function generateMetadata(): Promise<Metadata> {
  const profile = await getProfile();
  return {
    title: "About",
    description: profile.intro.slice(0, 160),
    alternates: { canonical: "/about" },
  };
}

/** One section of the CV: label on the left, content on the right. */
function Section({ label, children }: { label: string; children: ReactNode }) {
  return (
    <Reveal as="section" className="grid-12 gap-y-5 border-t border-line pt-4 md:gap-y-6 md:pt-5">
      <h2 className="meta col-span-12 text-mute md:col-span-3">{label}</h2>
      <div className="col-span-12 md:col-span-9">{children}</div>
    </Reveal>
  );
}

function List({ items }: { items: string[] }) {
  return (
    <ul className="grid grid-cols-2 gap-x-6 gap-y-1.5 text-[15px] sm:grid-cols-3">
      {items.map((s) => (
        <li key={s}>{s}</li>
      ))}
    </ul>
  );
}

export default async function AboutPage() {
  const p = await getProfile();

  return (
    <>
      <section className="frame pt-3 md:pt-8">
        <LabelRow left="About" right={p.location} className="animate-[fade_0.9s_var(--ease-calm)_both]" />
        <div className="grid-12 mt-5 gap-y-9 md:mt-12 md:gap-y-12">
          {p.portrait && (
            <div className="col-span-12 animate-[fade_1.3s_var(--ease-calm)_0.1s_both] sm:col-span-8 md:col-span-5">
              <div className="relative aspect-[4/5] overflow-hidden bg-soft md:sticky md:top-8">
                {/* next/image's fill needs a relative parent; the sticky frame keeps the layout. */}
                <div className="relative h-full w-full">
                  <Img
                    src={p.portrait.url}
                    alt={p.name}
                    fill
                    preload
                    sizes="(min-width: 768px) 40vw, 100vw"
                    className="object-cover grayscale"
                  />
                </div>
              </div>
            </div>
          )}
          <div className="col-span-12 md:col-span-6 md:col-start-7">
            <h1 className="heading animate-[rise_1.1s_var(--ease-calm)_both] text-[clamp(40px,11.5vw,60px)] md:text-[5.6vw] min-[1680px]:text-[94px]">
              {p.name}
            </h1>
            <p className="mt-3 text-[15px] text-mute md:mt-6 md:text-[12px] md:leading-[1.45]">{p.title}</p>
            <div className="mt-9 space-y-6 animate-[fade_1.2s_var(--ease-calm)_0.2s_both] md:mt-20 md:space-y-7">
              {p.bio && <p className="lead">{p.bio}</p>}
              {p.background && <p className="max-w-[58ch] text-[16px] leading-[1.6] md:text-[15px] md:leading-[1.65]">{p.background}</p>}
              {p.philosophy && (
                <p className="max-w-[58ch] text-[16px] leading-[1.6] text-mute md:text-[15px] md:leading-[1.65]">{p.philosophy}</p>
              )}
            </div>
            {p.cv && (
              <div className="mt-8 md:mt-14">
                <ArrowLink href={p.cv.url} className="text-[15px] md:text-[14px]">
                  Download CV
                </ArrowLink>
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="frame mt-20 space-y-12 md:mt-40 md:space-y-20">
        {p.experience.length > 0 && (
          <Section label="Experience">
            <ol>
              {p.experience.map((e, i) => (
                <li
                  key={`${e.role}-${e.company}-${i}`}
                  className="grid grid-cols-[2.25rem_1fr] gap-x-4 border-b border-line py-5 first:pt-0 last:border-b-0 md:grid-cols-[3rem_1fr_1fr_8rem] md:gap-x-6"
                >
                  <span className="meta pt-[3px] text-mute md:pt-1">{String(i + 1).padStart(2, "0")}</span>
                  <div>
                    {e.period && <p className="meta mb-1 text-mute md:hidden">{e.period}</p>}
                    <h3 className="text-[17px] leading-snug tracking-[-0.01em]">{e.role}</h3>
                    <p className="meta mt-0.5 text-mute">{[e.company, e.location].filter(Boolean).join(", ")}</p>
                  </div>
                  {e.summary && (
                    <p className="col-start-2 mt-3 max-w-[52ch] text-[15px] leading-[1.6] text-mute md:col-start-3 md:mt-0 md:text-[14px]">
                      {e.summary}
                    </p>
                  )}
                  <p className="meta hidden justify-self-end pt-1 md:block">{e.period}</p>
                </li>
              ))}
            </ol>
          </Section>
        )}

        {p.education.length > 0 && (
          <Section label="Education">
            <ul className="space-y-4">
              {p.education.map((e, i) => (
                <li key={i} className="flex flex-col justify-between gap-1 sm:flex-row sm:items-baseline">
                  <div>
                    <h3 className="text-[17px] leading-snug tracking-[-0.01em]">{e.degree}</h3>
                    <p className="meta text-mute">{e.institution}</p>
                  </div>
                  <p className="meta">{e.period}</p>
                </li>
              ))}
            </ul>
          </Section>
        )}

        {p.software.length > 0 && (
          <Section label="Software">
            <List items={p.software} />
          </Section>
        )}

        {p.skills.length > 0 && (
          <Section label="Expertise">
            <List items={p.skills} />
          </Section>
        )}

        {p.languages.length > 0 && (
          <Section label="Languages">
            <List items={p.languages} />
          </Section>
        )}
      </div>
    </>
  );
}
