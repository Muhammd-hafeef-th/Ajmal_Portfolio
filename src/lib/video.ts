/** Shared (client + server) helpers for films: delivery URLs, posters and formatting. */
import { VIDEO_CATEGORY_LABELS, type Film, type Video, type VideoSource } from "./types";

/**
 * Delivery versions prepared by Cloudinary right after upload (eager, in the
 * background), so the first visitor never waits for them:
 *  - HLS adaptive streaming (sp_auto: renditions up to 1080p, chosen per
 *    connection and screen), the main source;
 *  - one H.264 MP4 up to 1920 px on the long side, for browsers without HLS
 *    support and for the admin preview.
 * The URL transformations must match these strings exactly to use the
 * prepared files. Parameters are in alphabetical order, as Cloudinary stores them.
 */
export const VIDEO_HLS_TRANSFORM = "sp_auto";
export const VIDEO_MP4_TRANSFORM = "c_limit,h_1920,q_auto:good,vc_h264,w_1920";
export const VIDEO_EAGER = `${VIDEO_HLS_TRANSFORM}/m3u8|${VIDEO_MP4_TRANSFORM}/mp4`;

/** Formats accepted for upload (checked in the browser, by the signature and on the server). */
export const VIDEO_FORMATS = ["mp4", "mov", "webm", "m4v"] as const;
export const VIDEO_MIME_TYPES = ["video/mp4", "video/quicktime", "video/webm", "video/x-m4v"];

const BASE_RE = /^(https:\/\/res\.cloudinary\.com\/[^/]+\/video\/upload)\//;

function cloudinaryBase(url: string) {
  return url.match(BASE_RE)?.[1] ?? null;
}

type Deliverable = Pick<VideoSource, "provider" | "url" | "publicId" | "version" | "format"> & { hls?: boolean };

/** Playback URLs. Nothing here is requested until a visitor presses play. */
export function deliveryFor(source: Deliverable): { hls: string | null; file: string; fileType: string } {
  const base = source.provider === "cloudinary" ? cloudinaryBase(source.url) : null;
  if (base && source.publicId) {
    const v = source.version ? `v${source.version}/` : "";
    return {
      hls: source.hls ? `${base}/${VIDEO_HLS_TRANSFORM}/${v}${source.publicId}.m3u8` : null,
      file: `${base}/${VIDEO_MP4_TRANSFORM}/${v}${source.publicId}.mp4`,
      fileType: "video/mp4",
    };
  }
  const type = source.format === "webm" ? "video/webm" : source.format === "mov" ? "video/quicktime" : "video/mp4";
  return { hls: null, file: source.url, fileType: type };
}

/**
 * The frame used when no poster is chosen: a little way in, so a fade from
 * black at the start of a film is never the poster.
 */
export function autoPosterTime(duration: number) {
  if (!duration || duration <= 0) return 1;
  const t = Math.min(Math.max(duration * 0.2, 1), 4);
  return Math.round(Math.min(t, Math.max(0, duration - 0.2)) * 10) / 10;
}

/** A still frame of a Cloudinary video as an image URL (resized and optimised by the image loader). */
export function framePosterUrl(source: Deliverable, time: number | null, duration: number) {
  const base = source.provider === "cloudinary" ? cloudinaryBase(source.url) : null;
  if (!base || !source.publicId) return null;
  const t = time === null ? autoPosterTime(duration) : Math.max(0, Math.min(time, Math.max(0, duration - 0.1)));
  const v = source.version ? `v${source.version}/` : "";
  return `${base}/so_${Number(t.toFixed(2))}/${v}${source.publicId}.jpg`;
}

export function formatDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds || 0));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const pad = (n: number) => String(n).padStart(2, "0");
  return h ? `${h}:${pad(m)}:${pad(s % 60)}` : `${pad(m)}:${pad(s % 60)}`;
}

/** "1 minute 24 seconds", for screen readers. */
export function spokenDuration(seconds: number) {
  const s = Math.max(0, Math.round(seconds || 0));
  const m = Math.floor(s / 60);
  const parts = [m ? `${m} minute${m === 1 ? "" : "s"}` : "", s % 60 ? `${s % 60} second${s % 60 === 1 ? "" : "s"}` : ""];
  return parts.filter(Boolean).join(" ") || "0 seconds";
}

export function formatBytes(bytes: number) {
  if (!bytes) return "—";
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(bytes < 10 * 1024 * 1024 ? 1 : 0)} MB`;
  return `${(bytes / 1024 / 1024 / 1024).toFixed(2)} GB`;
}

export type Orientation = "landscape" | "portrait" | "square";

export function orientationOf(width: number, height: number): Orientation {
  if (!width || !height) return "landscape";
  const r = width / height;
  return r > 1.15 ? "landscape" : r < 0.87 ? "portrait" : "square";
}

/**
 * How a film's poster sits in the showcase. Desktop: one 16:9 screen; films
 * close to 16:9 fill it, anything else (cinemascope, square, vertical) is
 * shown whole on the dark screen. Phones: landscape films fill a 4:3 frame
 * around the focal point; square and vertical films get a taller 4:5 frame
 * and are shown whole, never cropped.
 */
export function filmFrame(width: number, height: number) {
  const o = orientationOf(width, height);
  return {
    orientation: o,
    // Posters fill their frame edge to edge, framed by the focal point; the player
    // itself always shows the whole film at its own proportions.
    desktopFit: "cover" as const,
    mobileRatio: o === "landscape" ? 4 / 3 : 4 / 5,
    mobileFit: "cover" as const,
  };
}

/**
 * Up to this upload size a film is played as one H.264 MP4 rather than by
 * adaptive streaming. Adaptive players start from a bandwidth guess and show a
 * low rendition for the first segment (~4 s); for a short film the whole MP4
 * (re-encoded with q_auto, usually smaller than the upload) arrives as fast.
 */
export const DIRECT_PLAY_MAX_BYTES = 40 * 1024 * 1024;

/**
 * The public shape of a film. Only ready videos with a poster qualify, unless
 * `preview` (the admin preview, which may show a video still processing).
 * `project` is a project visitors can open, or null for no link.
 */
export function toFilm(
  v: Video,
  project: { slug: string; title: string } | null,
  { preview = false, source = v.source }: { preview?: boolean; source?: VideoSource | null } = {},
): Film | null {
  if (!source || (!preview && source.processing !== "ready")) return null;
  const frame = framePosterUrl(source, v.posterTime, source.duration);
  const poster = v.poster ?? (frame ? { url: frame, width: source.width, height: source.height } : null);
  if (!poster) return null; // never a film without a poster
  const play = deliveryFor(source);
  return {
    id: v.id,
    title: v.title,
    category: VIDEO_CATEGORY_LABELS[v.category],
    location: v.location,
    year: v.year,
    duration: source.duration,
    width: source.width,
    height: source.height,
    poster: { url: poster.url, width: poster.width, height: poster.height, alt: `${v.title} — film still`, focal: v.posterFocal },
    hls: play.hls,
    file: play.file,
    fileType: play.fileType,
    preferFile: !play.hls || (source.bytes > 0 && source.bytes <= DIRECT_PLAY_MAX_BYTES),
    captions: v.captions ? { url: v.captions.url, label: v.captions.label || "Captions", lang: v.captions.lang || "en" } : null,
    project: project ? { href: `/projects/${project.slug}`, title: project.title } : null,
  };
}

/** The poster to show for a film: a custom image, else the chosen (or automatic) frame. */
export function posterOf(v: Pick<Video, "poster" | "posterTime">, source: VideoSource | null) {
  return v.poster?.url ?? (source ? framePosterUrl(source, v.posterTime, source.duration) : null);
}
