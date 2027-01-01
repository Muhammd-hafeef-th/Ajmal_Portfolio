import { Img } from "@/components/ui/img";
import { ArrowLink, LabelRow } from "@/components/site/bits";
import { FilmShowcase } from "@/components/site/film-showcase-lazy";
import { HeroOpening } from "@/components/site/hero-opening";
import { ProjectChapter, chapterVariants } from "@/components/site/project-chapter";
import { Reveal } from "@/components/site/reveal";
import { getFilms, getProfile, getSettings, getShowcase } from "@/lib/data";

export default async function HomePage() {
  const [settings, profile, showcase, films] = await Promise.all([getSettings(), getProfile(), getShowcase(), getFilms()]);
  const variants = chapterVariants(showcase);
  const total = showcase.length;

  return (
    <>
      {/* The cover: a typographic opening that fills the first screen. */}
      <HeroOpening
        heading={settings.heroHeading}
        layout={settings.heroLayout}
        name={profile.name}
        title={profile.title}
        location={profile.location}
        exploreLabel={settings.heroExploreLabel}
        drawing={settings.heroDrawing}
      />

      {/* About */}
      <section className="frame mt-20 md:mt-36" aria-labelledby="about">
        <LabelRow left={<span id="about">About</span>} right={profile.location} />
        <div className="grid-12 mt-5 gap-y-8 md:mt-8 md:gap-y-10">
          {profile.portrait && (
            <Reveal className="col-span-12 sm:col-span-8 md:col-span-5">
              <div className="relative aspect-[4/5] overflow-hidden bg-soft">
                <Img
                  src={profile.portrait.url}
                  alt={profile.name}
                  fill
                  sizes="(min-width: 768px) 40vw, 100vw"
                  className="object-cover grayscale"
                />
              </div>
            </Reveal>
          )}
          <Reveal className="col-span-12 flex flex-col justify-end md:col-span-6 md:col-start-7" delay={0.1}>
            <p className="lead max-w-[30ch]">{profile.intro}</p>
            <div className="mt-7 md:mt-10">
              <ArrowLink href="/about" className="text-[15px] md:text-[14px]">
                More about me
              </ArrowLink>
            </div>
          </Reveal>
        </div>
      </section>

      {/* Selected work: one chapter per project. */}
      {total > 0 && (
        <section id="work" tabIndex={-1} aria-labelledby="work-title" className="scroll-mt-4 pt-20 outline-none md:pt-36">
          <div className="frame grid-12 gap-y-5">
            <p className="meta col-span-12 flex gap-3 md:col-span-4">
              <span id="work-title">Selected work</span>
              <span className="tabular-nums text-mute">({String(total).padStart(2, "0")})</span>
            </p>
            {settings.heroIntro && (
              <Reveal className="col-span-12 md:col-span-6 md:col-start-7">
                <p className="lead max-w-[34ch]">{settings.heroIntro}</p>
              </Reveal>
            )}
          </div>

          <div className="mt-12 space-y-[72px] md:mt-24 md:space-y-44">
            {showcase.map((project, i) => (
              <ProjectChapter key={project.id} project={project} variant={variants[i]} number={i + 1} total={total} />
            ))}
          </div>

          <div className="frame mt-16 flex border-t border-line pt-5 md:mt-32 md:justify-end md:border-0 md:pt-0">
            <ArrowLink href="/projects" className="text-[15px] md:text-[14px]">
              View all projects
            </ArrowLink>
          </div>
        </section>
      )}

      {/* Films: hidden entirely until at least one is published and ready. */}
      {films.length > 0 && <FilmShowcase films={films} />}
    </>
  );
}
