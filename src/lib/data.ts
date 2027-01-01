import "server-only";
import { Types } from "mongoose";
import { unstable_cache } from "next/cache";
import { connectDB } from "./db";
import { CategoryModel, ProfileModel, ProjectModel, SettingsModel, VideoModel } from "./models";
import { coverOf, toCategory, toProfile, toProject, toSettings, toSummary, toVideo } from "./serialize";
import {
  type Asset,
  type Category,
  type Film,
  type FocalPoint,
  type HeroItem,
  type Project,
  type ProjectSummary,
  type ShowcaseImage,
  type ShowcaseProject,
} from "./types";
import { toFilm } from "./video";

/**
 * Public, cached reads. Every admin mutation calls revalidateTag(CONTENT_TAG),
 * so published changes appear immediately without a redeploy.
 */
export const CONTENT_TAG = "content";
const opts = { tags: [CONTENT_TAG], revalidate: 3600 };

export const PAGE_SIZE = 12;

/**
 * Demonstration projects (created by `npm run seed:portfolio`) are shown while
 * developing, and on a production site only with SHOW_DEMO_PROJECTS=true, so
 * sample work is never presented publicly as the designer's own by accident.
 */
export function demoProjectsVisible() {
  const flag = process.env.SHOW_DEMO_PROJECTS;
  if (flag === "true") return true;
  if (flag === "false") return false;
  return process.env.NODE_ENV !== "production";
}

/** The filter for anything a visitor may see. */
function visible(extra: Record<string, unknown> = {}) {
  return { status: "published" as const, ...(demoProjectsVisible() ? {} : { isDemo: { $ne: true } }), ...extra };
}

async function categoryMap() {
  const cats = (await CategoryModel.find().sort({ order: 1, name: 1 }).lean()).map(toCategory);
  return { cats, map: new Map(cats.map((c) => [c.id, c])) };
}

export const getSettings = unstable_cache(
  async () => {
    await connectDB();
    return toSettings(await SettingsModel.findOne({ key: "main" }).lean());
  },
  ["settings"],
  opts,
);

export const getProfile = unstable_cache(
  async () => {
    await connectDB();
    return toProfile(await ProfileModel.findOne({ key: "main" }).lean());
  },
  ["profile"],
  opts,
);

/** Categories that contain at least one published project. */
export const getCategoriesInUse = unstable_cache(
  async (): Promise<Category[]> => {
    await connectDB();
    const used = new Set((await ProjectModel.distinct("category", visible())).map(String));
    const { cats } = await categoryMap();
    return cats.filter((c) => used.has(c.id));
  },
  ["categories-in-use"],
  opts,
);

const CENTER = { x: 50, y: 50 };
const SHOWCASE_FALLBACK_COUNT = 3;
const HOMEPAGE_MAX = 9;

function showcaseImage(img: (Asset & { alt?: string }) | null, alt: string, focal: FocalPoint): ShowcaseImage | null {
  if (!img?.url) return null;
  return {
    url: img.url,
    width: img.width,
    height: img.height,
    ...(img.publicId ? { publicId: img.publicId } : {}),
    alt: img.alt || alt,
    focal,
  };
}

function toShowcase(project: Project, item?: HeroItem): ShowcaseProject | null {
  const cover = coverOf(project);
  const byKey = (key: string) => (key ? (project.images.find((i) => i.key === key) ?? null) : null);
  const alt = project.title;
  // Desktop: custom upload → chosen gallery image → cover (also when the chosen image was removed).
  const image = showcaseImage(item?.image ?? byKey(item?.imageKey ?? "") ?? cover, alt, item?.focal ?? CENTER);
  if (!image) return null;
  // Phones: a separate image when chosen, otherwise the desktop image with its own focal point.
  const mobileFocal = item?.mobileFocal ?? CENTER;
  const mobileSource = item?.mobileImage ?? byKey(item?.mobileImageKey ?? "");
  const mobile = mobileSource
    ? showcaseImage(mobileSource, alt, mobileFocal)
    : mobileFocal.x !== image.focal.x || mobileFocal.y !== image.focal.y
      ? { ...image, focal: mobileFocal }
      : null;
  return {
    id: project.id,
    href: `/projects/${project.slug}`,
    title: project.title,
    location: project.location,
    year: project.year,
    category: project.category?.name ?? "",
    image,
    mobile,
  };
}

/**
 * The homepage project chapters, in one list so nothing is shown twice:
 *  1. the projects chosen under Settings → Featured projects showcase, with
 *     their image choices (unpublished or deleted ones are skipped);
 *  2. then the other "Selected projects" for the homepage, with their covers.
 * With neither configured, the first published projects are shown.
 */
export const getShowcase = unstable_cache(
  async (): Promise<ShowcaseProject[]> => {
    await connectDB();
    const settings = toSettings(await SettingsModel.findOne({ key: "main" }).lean());
    const { map } = await categoryMap();
    const ids = [...new Set([...settings.heroProjects.map((h) => h.projectId), ...settings.featuredProjectIds])];
    const docs = ids.length ? await ProjectModel.find(visible({ _id: { $in: ids } })).lean() : [];
    const byId = new Map(docs.map((d) => [String(d._id), toProject(d, map)]));

    const items: ShowcaseProject[] = [];
    const seen = new Set<string>();
    const add = (s: ShowcaseProject | null) => {
      if (s && !seen.has(s.id) && items.length < HOMEPAGE_MAX) {
        seen.add(s.id);
        items.push(s);
      }
    };
    for (const h of settings.heroProjects) {
      const p = byId.get(h.projectId);
      if (p) add(toShowcase(p, h));
    }
    for (const id of settings.featuredProjectIds) {
      const p = byId.get(id);
      if (p) add(toShowcase(p));
    }
    if (items.length === 0) {
      const first = await ProjectModel.find(visible()).sort({ order: 1, _id: 1 }).limit(SHOWCASE_FALLBACK_COUNT).lean();
      for (const d of first) add(toShowcase(toProject(d, map)));
    }
    return items;
  },
  ["showcase"],
  opts,
);

/**
 * Lists and "Next project" previews show one photograph per project, so only
 * the cover is read from the database, not the whole gallery.
 */
const SUMMARY_FIELDS = {
  title: 1,
  slug: 1,
  location: 1,
  year: 1,
  category: 1,
  coverKey: 1,
  status: 1,
  order: 1,
  isDemo: 1,
  images: {
    $let: {
      vars: { cover: { $slice: [{ $filter: { input: "$images", cond: { $eq: ["$$this.key", "$coverKey"] } } }, 1] } },
      in: { $cond: [{ $gt: [{ $size: "$$cover" }, 0] }, "$$cover", { $slice: ["$images", 1] }] },
    },
  },
};

async function summaries(filter: Record<string, unknown>, limit: number) {
  return ProjectModel.aggregate([{ $match: filter }, { $sort: { order: 1, _id: 1 } }, { $limit: limit }, { $project: SUMMARY_FIELDS }]);
}

export const getPublishedProjects = unstable_cache(
  async (categorySlug: string | null, limit: number) => {
    await connectDB();
    const { cats, map } = await categoryMap();
    const filter: Record<string, unknown> = visible();
    if (categorySlug) {
      const cat = cats.find((c) => c.slug === categorySlug);
      if (!cat) return { items: [] as ProjectSummary[], total: 0 };
      filter.category = new Types.ObjectId(cat.id);
    }
    const [docs, total] = await Promise.all([summaries(filter, limit), ProjectModel.countDocuments(filter)]);
    return { items: docs.map((d) => toSummary(toProject(d, map))), total };
  },
  ["published-projects"],
  opts,
);

export const getProjectBySlug = unstable_cache(
  async (slug: string): Promise<{ project: Project; next: ProjectSummary | null } | null> => {
    await connectDB();
    const doc = await ProjectModel.findOne(visible({ slug })).lean();
    if (!doc) return null;
    const { map } = await categoryMap();
    const project = toProject(doc, map);
    const next = await getNextProject(project);
    return { project, next: next ? toSummary(toProject(next, map)) : null };
  },
  ["project-by-slug"],
  opts,
);

export async function getNextProject(project: Pick<Project, "id" | "order">) {
  const id = new Types.ObjectId(project.id);
  const [after] = await summaries(
    visible({ _id: { $ne: id }, $or: [{ order: { $gt: project.order } }, { order: project.order, _id: { $gt: id } }] }),
    1,
  );
  if (after) return after;
  // Wrap around to the first project.
  const [first] = await summaries(visible({ _id: { $ne: id } }), 1);
  return first ?? null;
}

export const getSitemapEntries = unstable_cache(
  async () => {
    await connectDB();
    const docs = await ProjectModel.find(visible()).select("slug updatedAt").sort({ order: 1 }).lean();
    return docs.map((d) => ({
      slug: d.slug,
      updatedAt: d.updatedAt ? new Date(d.updatedAt).toISOString() : undefined,
    }));
  },
  ["sitemap"],
  opts,
);

const FILMS_MAX = 12;

/**
 * The homepage films ("Spaces in Motion"): published, shown on the homepage
 * and fully processed, in the administrator's order. Only the fields the
 * showcase needs are read, and no video file is ever requested here.
 */
export const getFilms = unstable_cache(
  async (): Promise<Film[]> => {
    await connectDB();
    const docs = await VideoModel.find({ status: "published", showOnHomepage: true, "source.processing": "ready" })
      .select("title location year category project source poster posterTime posterFocal captions status showOnHomepage order")
      .sort({ order: 1, _id: 1 })
      .limit(FILMS_MAX)
      .lean();
    const ids = [...new Set(docs.map((d) => d.project).filter(Boolean).map(String))];
    const linked = ids.length ? await ProjectModel.find(visible({ _id: { $in: ids } })).select("slug title").lean() : [];
    const projects = new Map(linked.map((p) => [String(p._id), { slug: p.slug, title: p.title }]));
    return docs
      .map((d) => {
        const v = toVideo(d);
        return toFilm(v, v.projectId ? (projects.get(v.projectId) ?? null) : null);
      })
      .filter((f): f is Film => f !== null);
  },
  ["films"],
  opts,
);

