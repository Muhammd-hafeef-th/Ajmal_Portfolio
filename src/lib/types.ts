export const IMAGE_LAYOUTS = ["full", "half", "original", "portrait", "drawing"] as const;
export type ImageLayout = (typeof IMAGE_LAYOUTS)[number];

export const LAYOUT_LABELS: Record<ImageLayout, string> = {
  full: "Full width",
  half: "Side by side",
  original: "Original ratio",
  portrait: "Portrait",
  drawing: "Drawing / floor plan",
};

export type Asset = {
  url: string;
  publicId?: string;
  width: number;
  height: number;
};

export type ProjectImage = Asset & {
  key: string;
  alt: string;
  layout: ImageLayout;
  /** Optional short technical label shown with the image, e.g. "Spatial Planning". */
  label: string;
};

export type Category = { id: string; name: string; slug: string; order: number };

export type ProjectStatus = "draft" | "published";

export type Project = {
  id: string;
  title: string;
  slug: string;
  categoryId: string | null;
  category: Category | null;
  location: string;
  year: string;
  area: string;
  role: string;
  credits: string;
  description: string;
  images: ProjectImage[];
  coverKey: string;
  status: ProjectStatus;
  order: number;
  /** A demonstration project (sample content), not the designer's own work. */
  isDemo: boolean;
  updatedAt: string;
};

/** The small shape used in galleries and lists. */
export type ProjectSummary = {
  id: string;
  title: string;
  slug: string;
  location: string;
  year: string;
  category: string;
  cover: ProjectImage | null;
};

export type Experience = {
  role: string;
  company: string;
  location: string;
  period: string;
  summary: string;
};

export type Education = { degree: string; institution: string; period: string };

export type Profile = {
  name: string;
  title: string;
  location: string;
  intro: string;
  bio: string;
  background: string;
  philosophy: string;
  portrait: Asset | null;
  experience: Experience[];
  education: Education[];
  software: string[];
  skills: string[];
  languages: string[];
  cv: { url: string; publicId?: string } | null;
  email: string;
  phone: string;
  whatsapp: string;
  behance: string;
  linkedin: string;
  instagram: string;
};

/** A point of interest in an image, in percent (0–100) from the top left. */
export type FocalPoint = { x: number; y: number };

/**
 * One project in the homepage showcase (the chapters below the opening),
 * as configured in the admin. Stored as `heroProjects` for compatibility.
 */
export type HeroItem = {
  projectId: string;
  /** A gallery image of the project; "" uses the project's cover. */
  imageKey: string;
  /** A custom upload; takes precedence over imageKey. */
  image: Asset | null;
  focal: FocalPoint;
  /** A gallery image for phones; "" uses the desktop image. */
  mobileImageKey: string;
  /** A custom upload for phones; takes precedence over mobileImageKey. */
  mobileImage: Asset | null;
  mobileFocal: FocalPoint;
};

export type ShowcaseImage = Asset & { alt: string; focal: FocalPoint };

/** A resolved, public showcase chapter (published projects only). */
export type ShowcaseProject = {
  id: string;
  href: string;
  title: string;
  location: string;
  year: string;
  category: string;
  image: ShowcaseImage;
  /** A separate phone image or crop, when configured. */
  mobile: ShowcaseImage | null;
};

/* ── Films (architectural videos) ─────────────────────── */

export const VIDEO_CATEGORIES = [
  "interior-walkthrough",
  "exterior-walkthrough",
  "architectural-animation",
  "cinematic-visualization",
  "3d-rendering",
  "concept-film",
] as const;
export type VideoCategory = (typeof VIDEO_CATEGORIES)[number];

export const VIDEO_CATEGORY_LABELS: Record<VideoCategory, string> = {
  "interior-walkthrough": "Interior Walkthrough",
  "exterior-walkthrough": "Exterior Walkthrough",
  "architectural-animation": "Architectural Animation",
  "cinematic-visualization": "Cinematic Visualization",
  "3d-rendering": "3D Rendering",
  "concept-film": "Concept Film",
};

/** processing: uploaded, delivery versions still being prepared; failed: see `error`. */
export type VideoProcessing = "processing" | "ready" | "failed";

/** An uploaded video file and the facts read back from the media service. */
export type VideoSource = {
  provider: "cloudinary" | "local";
  publicId: string;
  assetId: string;
  version: number;
  /** The original upload (never sent to visitors as is). */
  url: string;
  width: number;
  height: number;
  /** Seconds. */
  duration: number;
  bytes: number;
  format: string;
  /** An HLS (adaptive streaming) version was prepared and verified. */
  hls: boolean;
  processing: VideoProcessing;
  /** Administrator-only diagnostics when processing failed. */
  error: string;
};

export type Captions = { url: string; publicId?: string; label: string; lang: string };

/** A film as edited in the admin. */
export type Video = {
  id: string;
  title: string;
  description: string;
  location: string;
  year: string;
  category: VideoCategory;
  projectId: string | null;
  /** The live video. */
  source: VideoSource | null;
  /** A replacement still being processed; the live video stays online until it is ready. */
  pending: VideoSource | null;
  /** A custom poster image; otherwise a frame of the video is used. */
  poster: Asset | null;
  /** The frame used as poster, in seconds; null = chosen automatically. */
  posterTime: number | null;
  posterFocal: FocalPoint;
  captions: Captions | null;
  status: ProjectStatus;
  showOnHomepage: boolean;
  order: number;
  updatedAt: string;
};

/** A film as delivered to the public site: only what the showcase and player need. */
export type Film = {
  id: string;
  title: string;
  category: string;
  location: string;
  year: string;
  duration: number;
  width: number;
  height: number;
  poster: ShowcaseImage;
  /** HLS manifest (adaptive streaming) when available, and an MP4 (or WebM) fallback. */
  hls: string | null;
  file: string;
  fileType: string;
  /**
   * A short, light film: the full-resolution MP4 is played directly (sharp from
   * the first frame, cached by the browser) unless the connection is constrained.
   */
  preferFile: boolean;
  captions: { url: string; label: string; lang: string } | null;
  project: { href: string; title: string } | null;
};

export const HERO_LAYOUTS = ["stepped", "flush"] as const;
export type HeroLayout = (typeof HERO_LAYOUTS)[number];

export type Settings = {
  siteTitle: string;
  seoDescription: string;
  wordmark: string;
  logo: Asset | null;
  favicon: Asset | null;
  /** The image used when the site is shared (social previews). */
  heroImage: Asset | null;
  /** The short introduction that opens the project showcase. */
  heroIntro: string;
  /** The opening heading; each line of text is one line on the page. */
  heroHeading: string;
  /** "stepped" indents the second line; "flush" aligns every line left. */
  heroLayout: HeroLayout;
  heroExploreLabel: string;
  /** Show the small architectural line drawing in the opening. */
  heroDrawing: boolean;
  footerNote: string;
  copyright: string;
  featuredProjectIds: string[];
  heroProjects: HeroItem[];
  /** From the former carousel. Kept for compatibility; no longer used. */
  heroAutoplay: boolean;
  heroInterval: number;
};
