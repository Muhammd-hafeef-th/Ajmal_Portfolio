import { PageTitle } from "@/components/admin/page-title";
import { CategoryManager } from "@/components/admin/category-manager";
import { FeaturedManager } from "@/components/admin/featured-manager";
import { HeroForm } from "@/components/admin/hero-form";
import { ShowcaseManager } from "@/components/admin/showcase-manager";
import { PasswordForm, SettingsForm } from "@/components/admin/settings-form";
import { Panel } from "@/components/admin/ui";
import { requireAdminPage } from "@/lib/auth-guard";
import { adminCategories, adminProfile, adminProjects, adminSettings } from "@/lib/admin-data";
import { toSummary } from "@/lib/serialize";

export const metadata = { title: "Settings" };

export default async function SettingsPage() {
  await requireAdminPage();
  const [settings, projects, categories, profile] = await Promise.all([
    adminSettings(),
    adminProjects(),
    adminCategories(),
    adminProfile(),
  ]);
  const {
    featuredProjectIds,
    heroProjects,
    heroAutoplay: _autoplay,
    heroInterval: _interval,
    heroHeading,
    heroLayout,
    heroExploreLabel,
    heroDrawing,
    ...form
  } = settings;
  void _autoplay;
  void _interval;
  const summaries = projects.map((p) => ({ ...toSummary(p), published: p.status === "published" }));
  const heroOptions = projects.map((p) => ({
    id: p.id,
    title: p.title,
    location: p.location,
    year: p.year,
    published: p.status === "published",
    coverKey: p.coverKey,
    images: p.images,
  }));

  return (
    <>
      <PageTitle title="Settings" description="Homepage, identity, search and footer. Changes are published when you save." />

      <h2 className="mb-4 text-[12px] tracking-[0.08em] text-mute uppercase">Homepage</h2>
      <div className="space-y-10">
        <div id="opening" className="scroll-mt-8">
          <Panel
            title="Opening"
            description="The typographic first screen of the homepage: your heading, name, profession and location."
          >
            <HeroForm
              initial={{
                heading: heroHeading,
                layout: heroLayout,
                exploreLabel: heroExploreLabel,
                drawing: heroDrawing,
                name: profile.name,
                title: profile.title,
                location: profile.location,
              }}
            />
          </Panel>
        </div>
        <div id="hero" className="scroll-mt-8">
          <Panel
            title="Featured projects showcase"
            description="The project chapters directly below the opening, each with its own photograph and crop. Drag to reorder — the first opens the showcase. Each project links to its page."
          >
            <ShowcaseManager projects={heroOptions} items={heroProjects} />
          </Panel>
        </div>
        <div id="homepage" className="scroll-mt-8">
          <Panel
            title="More homepage projects"
            description="Further projects for the homepage, shown after the showcase with their cover photographs. A project already in the showcase is not repeated. Changes save automatically."
          >
            <FeaturedManager projects={summaries} featuredIds={featuredProjectIds} />
          </Panel>
        </div>
      </div>

      <div className="mt-10">
        <SettingsForm settings={form} />
      </div>

      <h2 className="mt-16 mb-4 text-[12px] tracking-[0.08em] text-mute uppercase">Projects & account</h2>

      <div className="space-y-10">
        <div id="categories" className="scroll-mt-8">
          <Panel title="Categories" description="Used for the filters on the Projects page. Drag to reorder; edit a name in place.">
            <CategoryManager categories={categories} />
          </Panel>
        </div>
        <Panel title="Password" description="Change the password used to sign in to this dashboard.">
          <PasswordForm />
        </Panel>
      </div>
    </>
  );
}
