import {
  VIDEO_CATEGORIES,
  type Asset,
  type Category,
  type HeroItem,
  type Profile,
  type Project,
  type ProjectImage,
  type ProjectSummary,
  type Settings,
  type Video,
  type VideoSource,
} from "./types";
import { defaultProfile, defaultSettings } from "./defaults";

/* eslint-disable @typescript-eslint/no-explicit-any */

export function toAsset(a: any): Asset | null {
  if (!a?.url) return null;
  return {
    url: a.url,
    ...(a.publicId ? { publicId: a.publicId } : {}),
    width: a.width ?? 0,
    height: a.height ?? 0,
  };
}

export function toCategory(c: any): Category {
  return { id: String(c._id), name: c.name, slug: c.slug, order: c.order ?? 0 };
}

function toImage(i: any): ProjectImage {
  return {
    key: i.key,
    url: i.url,
    ...(i.publicId ? { publicId: i.publicId } : {}),
    width: i.width ?? 0,
    height: i.height ?? 0,
    alt: i.alt ?? "",
    layout: i.layout ?? "full",
    label: i.label ?? "",
  };
}

export function toProject(p: any, categories: Map<string, Category>): Project {
  const categoryId = p.category ? String(p.category) : null;
  return {
    id: String(p._id),
    title: p.title,
    slug: p.slug,
    categoryId,
    category: categoryId ? (categories.get(categoryId) ?? null) : null,
    location: p.location ?? "",
    year: p.year ?? "",
    area: p.area ?? "",
    role: p.role ?? "",
    credits: p.credits ?? "",
    description: p.description ?? "",
    images: (p.images ?? []).map(toImage),
    coverKey: p.coverKey ?? "",
    status: p.status,
    order: p.order ?? 0,
    isDemo: p.isDemo === true,
    updatedAt: p.updatedAt ? new Date(p.updatedAt).toISOString() : "",
  };
}

export function coverOf(p: Pick<Project, "images" | "coverKey">): ProjectImage | null {
  return p.images.find((i) => i.key === p.coverKey) ?? p.images[0] ?? null;
}

export function toSummary(p: Project): ProjectSummary {
  return {
    id: p.id,
    title: p.title,
    slug: p.slug,
    location: p.location,
    year: p.year,
    category: p.category?.name ?? "",
    cover: coverOf(p),
  };
}

export function toProfile(d: any): Profile {
  if (!d) return defaultProfile;
  return {
    name: d.name ?? "",
    title: d.title ?? "",
    location: d.location ?? "",
    intro: d.intro ?? "",
    bio: d.bio ?? "",
    background: d.background ?? "",
    philosophy: d.philosophy ?? "",
    portrait: toAsset(d.portrait),
    experience: (d.experience ?? []).map((e: any) => ({
      role: e.role ?? "",
      company: e.company ?? "",
      location: e.location ?? "",
      period: e.period ?? "",
      summary: e.summary ?? "",
    })),
    education: (d.education ?? []).map((e: any) => ({
      degree: e.degree ?? "",
      institution: e.institution ?? "",
      period: e.period ?? "",
    })),
    software: [...(d.software ?? [])],
    skills: [...(d.skills ?? [])],
    languages: [...(d.languages ?? [])],
    cv: d.cv?.url ? { url: d.cv.url, ...(d.cv.publicId ? { publicId: d.cv.publicId } : {}) } : null,
    email: d.email ?? "",
    phone: d.phone ?? "",
    whatsapp: d.whatsapp ?? "",
    behance: d.behance ?? "",
    linkedin: d.linkedin ?? "",
    instagram: d.instagram ?? "",
  };
}

const clampPct = (n: unknown) => (typeof n === "number" && Number.isFinite(n) ? Math.min(100, Math.max(0, n)) : 50);
const toFocal = (f: any) => ({ x: clampPct(f?.x), y: clampPct(f?.y) });

function toHeroItem(h: any): HeroItem {
  return {
    projectId: String(h.project),
    imageKey: h.imageKey ?? "",
    image: toAsset(h.image),
    focal: toFocal(h.focal),
    mobileImageKey: h.mobileImageKey ?? "",
    mobileImage: toAsset(h.mobileImage),
    mobileFocal: toFocal(h.mobileFocal),
  };
}

function toVideoSource(s: any): VideoSource | null {
  if (!s?.url) return null;
  return {
    provider: s.provider === "local" ? "local" : "cloudinary",
    publicId: s.publicId ?? "",
    assetId: s.assetId ?? "",
    version: s.version ?? 0,
    url: s.url,
    width: s.width ?? 0,
    height: s.height ?? 0,
    duration: s.duration ?? 0,
    bytes: s.bytes ?? 0,
    format: s.format ?? "",
    hls: s.hls === true,
    processing: s.processing === "ready" || s.processing === "failed" ? s.processing : "processing",
    error: s.error ?? "",
  };
}

export function toVideo(d: any): Video {
  return {
    id: String(d._id),
    title: d.title ?? "",
    description: d.description ?? "",
    location: d.location ?? "",
    year: d.year ?? "",
    category: (VIDEO_CATEGORIES as readonly string[]).includes(d.category) ? d.category : "interior-walkthrough",
    projectId: d.project ? String(d.project) : null,
    source: toVideoSource(d.source),
    pending: toVideoSource(d.pending),
    poster: toAsset(d.poster),
    posterTime: typeof d.posterTime === "number" ? d.posterTime : null,
    posterFocal: toFocal(d.posterFocal),
    captions: d.captions?.url
      ? {
          url: d.captions.url,
          ...(d.captions.publicId ? { publicId: d.captions.publicId } : {}),
          label: d.captions.label ?? "",
          lang: d.captions.lang ?? "",
        }
      : null,
    status: d.status === "published" ? "published" : "draft",
    showOnHomepage: d.showOnHomepage !== false,
    order: d.order ?? 0,
    updatedAt: d.updatedAt ? new Date(d.updatedAt).toISOString() : "",
  };
}

export function toSettings(d: any): Settings {
  if (!d) return defaultSettings;
  return {
    siteTitle: d.siteTitle ?? "",
    seoDescription: d.seoDescription ?? "",
    wordmark: d.wordmark ?? "",
    logo: toAsset(d.logo),
    favicon: toAsset(d.favicon),
    heroImage: toAsset(d.heroImage),
    heroIntro: d.heroIntro ?? "",
    heroHeading: typeof d.heroHeading === "string" && d.heroHeading.trim() ? d.heroHeading : defaultSettings.heroHeading,
    heroLayout: d.heroLayout === "flush" ? "flush" : d.heroLayout === "stepped" ? "stepped" : defaultSettings.heroLayout,
    heroExploreLabel:
      typeof d.heroExploreLabel === "string" && d.heroExploreLabel.trim() ? d.heroExploreLabel : defaultSettings.heroExploreLabel,
    heroDrawing: typeof d.heroDrawing === "boolean" ? d.heroDrawing : defaultSettings.heroDrawing,
    footerNote: d.footerNote ?? "",
    copyright: d.copyright ?? "",
    featuredProjectIds: (d.featuredProjectIds ?? []).map(String),
    heroProjects: (d.heroProjects ?? []).filter((h: any) => h?.project).map(toHeroItem),
    heroAutoplay: d.heroAutoplay === true,
    heroInterval: typeof d.heroInterval === "number" ? Math.min(20, Math.max(3, d.heroInterval)) : 6,
  };
}
