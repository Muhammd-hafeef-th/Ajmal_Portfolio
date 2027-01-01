import "server-only";
import type { Types } from "mongoose";
import { cloudinary, destroyAssets, ownsPublicId } from "./cloudinary";
import { cloudinaryEnabled, env, localUploadsEnabled, videoMaxBytes, videoStreamingEnabled } from "./env";
import { VideoModel } from "./models";
import type { VideoSource } from "./types";
import { VIDEO_FORMATS, deliveryFor, framePosterUrl } from "./video";
import { cloudinaryUrl } from "./media";

/** A problem the administrator can act on; the message is shown as is. */
export class VideoRejected extends Error {}

export type UploadClaim = {
  provider: "cloudinary" | "local";
  publicId: string;
  url?: string;
  width?: number;
  height?: number;
  duration?: number;
  bytes?: number;
  format?: string;
};

/**
 * Turns an upload reported by the browser into a trusted VideoSource. For
 * Cloudinary, everything is read back from Cloudinary's Admin API: the asset
 * must exist, be a video in this site's video folder, and be within the size
 * limit; format, width, height and size come from Cloudinary, not the browser.
 * Cloudinary records no duration for chunked uploads (files over ~6 MB), so
 * then the running time the browser read from the file is used (display only).
 */
const MAX_DURATION = 4 * 60 * 60;
/** How long after an upload to keep waiting for the HLS version (Cloudinary's version is the upload time). */
const HLS_PATIENCE_S = 15 * 60;

export async function verifyUpload(claim: UploadClaim): Promise<VideoSource> {
  if (claim.provider === "local") {
    if (!localUploadsEnabled) throw new VideoRejected("Local uploads are only available in development.");
    if (!claim.url || !/^\/uploads\/[\w./-]+\.(mp4|webm|mov|m4v)$/.test(claim.url)) throw new VideoRejected("The upload could not be found.");
    return {
      provider: "local",
      publicId: "",
      assetId: "",
      version: 0,
      url: claim.url,
      width: Math.max(0, Math.round(claim.width ?? 0)),
      height: Math.max(0, Math.round(claim.height ?? 0)),
      duration: Math.max(0, claim.duration ?? 0),
      bytes: Math.max(0, Math.round(claim.bytes ?? 0)),
      format: claim.url.split(".").pop() ?? "",
      hls: false,
      processing: "ready",
      error: "",
    };
  }

  if (!cloudinaryEnabled) throw new VideoRejected("Video uploads are not configured.");
  if (!ownsPublicId(claim.publicId, "video")) throw new VideoRejected("This upload does not belong to the portfolio's video folder.");

  let r: Record<string, unknown>;
  try {
    r = await cloudinary.api.resource(claim.publicId, { resource_type: "video" });
  } catch {
    throw new VideoRejected("The uploaded video could not be found on Cloudinary. Please upload it again.");
  }
  const reject = async (message: string) => {
    await destroyAssets([claim.publicId], "video");
    throw new VideoRejected(message);
  };
  if (r.resource_type !== "video" || r.is_audio === true) await reject("This file is an audio file, not a video.");
  if (!(VIDEO_FORMATS as readonly string[]).includes(String(r.format))) await reject("Use an MP4, MOV or WebM video.");
  if (Number(r.bytes) > videoMaxBytes) await reject("This video is larger than the upload limit.");
  const claimed = Number(claim.duration);
  const duration = Number(r.duration) > 0 ? Number(r.duration) : claimed > 0 && claimed <= MAX_DURATION ? claimed : 0;
  if (!duration || !Number(r.width) || !Number(r.height)) await reject("Cloudinary could not read this video. Export it again as MP4 (H.264) and retry.");

  const source: VideoSource = {
    provider: "cloudinary",
    publicId: String(r.public_id),
    assetId: String(r.asset_id ?? ""),
    version: Number(r.version) || 0,
    url: String(r.secure_url),
    width: Number(r.width),
    height: Number(r.height),
    duration: Math.round(duration * 100) / 100,
    bytes: Number(r.bytes),
    format: String(r.format),
    hls: false,
    processing: "processing",
    error: "",
  };
  const check = await checkProcessing(source);
  return { ...source, processing: check.processing, error: check.error, hls: check.hls };
}

/**
 * HEAD a delivery URL: 200 ready; 423, or a gateway error (5xx), still being
 * prepared; anything else a failure. Asked for before the background version
 * exists, Cloudinary answers an HLS manifest with 504 for a while (measured:
 * ~20 s on a 5 s film) and then 200.
 */
async function probe(url: string): Promise<"ready" | "processing" | { error: string }> {
  try {
    const res = await fetch(url, { method: "HEAD", cache: "no-store", signal: AbortSignal.timeout(8000) });
    if (res.ok) return "ready";
    if (res.status === 423 || res.status >= 500) return "processing";
    return { error: `${res.status} ${res.headers.get("x-cld-error") ?? ""}`.trim() };
  } catch {
    // A slow first response while Cloudinary works on the file: check again later.
    return "processing";
  }
}

export type ProcessingCheck = Pick<VideoSource, "processing" | "error" | "hls"> & {
  /** What the admin sees: the video versions, then the poster frame, then ready. */
  stage: "processing" | "thumbnail" | "ready" | "failed";
};

/**
 * Whether the background versions of an upload are ready: the MP4, the
 * poster frame and, with streaming on, the HLS manifest. Without HLS (an
 * error or streaming switched off) the film still plays from the MP4.
 */
export async function checkProcessing(source: VideoSource): Promise<ProcessingCheck> {
  if (source.provider === "local") return { processing: "ready", error: "", hls: false, stage: "ready" };
  const d = deliveryFor({ ...source, hls: true });
  const poster = cloudinaryUrl(framePosterUrl(source, null, source.duration) ?? "", 640);
  const [file, still, hls] = await Promise.all([
    probe(d.file),
    probe(poster),
    videoStreamingEnabled && d.hls ? probe(d.hls) : Promise.resolve({ error: "streaming off" } as const),
  ]);
  const failure = [file, still].find((x) => typeof x === "object") as { error: string } | undefined;
  if (failure) {
    return { processing: "failed", error: `Cloudinary could not prepare this video (${failure.error}).`, hls: false, stage: "failed" };
  }
  // Adaptive streaming is a bonus: if it is still not there long after the upload, the MP4 alone is used.
  const hlsGaveUp = hls === "processing" && Date.now() / 1000 - source.version > HLS_PATIENCE_S;
  if (file === "processing" || (hls === "processing" && !hlsGaveUp)) return { processing: "processing", error: "", hls: false, stage: "processing" };
  if (still === "processing") return { processing: "processing", error: "", hls: false, stage: "thumbnail" };
  return { processing: "ready", error: "", hls: hls === "ready", stage: "ready" };
}

/** A minimal source for checking an upload that is not saved yet (public ID inside the video folder only). */
export function sourceForCheck(publicId: string, version: number, duration: number): VideoSource | null {
  if (!cloudinaryEnabled || !ownsPublicId(publicId, "video")) return null;
  return {
    provider: "cloudinary",
    publicId,
    assetId: "",
    version,
    url: `https://res.cloudinary.com/${env.cloudinary.cloudName}/video/upload/v${version}/${publicId}`,
    width: 0,
    height: 0,
    duration,
    bytes: 0,
    format: "",
    hls: false,
    processing: "processing",
    error: "",
  };
}

type VideoDoc = {
  _id: Types.ObjectId;
  source?: (VideoSource & { checkedAt?: Date | null }) | null;
  pending?: (VideoSource & { checkedAt?: Date | null }) | null;
  posterTime?: number | null;
};

/** True when another film still uses this Cloudinary video. */
async function videoInUse(publicId: string, except: Types.ObjectId | string) {
  if (!publicId) return false;
  return Boolean(
    await VideoModel.exists({ _id: { $ne: except }, $or: [{ "source.publicId": publicId }, { "pending.publicId": publicId }] }),
  );
}

/** Removes video files no longer used by any film (only inside this site's folder). */
// Each release only ever touches its own folder (videos, video-posters,
// video-captions) and only files no other film uses; project media is out of reach.
export async function releaseVideos(publicIds: string[], owner: Types.ObjectId | string) {
  const free: string[] = [];
  for (const id of publicIds) if (id && ownsPublicId(id, "video") && !(await videoInUse(id, owner))) free.push(id);
  await destroyAssets(free, "video");
}

export async function releaseImages(publicIds: string[], owner: Types.ObjectId | string) {
  const free: string[] = [];
  for (const id of publicIds) {
    if (id && ownsPublicId(id, "poster") && !(await VideoModel.exists({ _id: { $ne: owner }, "poster.publicId": id }))) free.push(id);
  }
  await destroyAssets(free, "image");
}

export async function releaseCaptions(publicIds: string[], owner: Types.ObjectId | string) {
  const free: string[] = [];
  for (const id of publicIds) {
    if (id && ownsPublicId(id, "caption") && !(await VideoModel.exists({ _id: { $ne: owner }, "captions.publicId": id }))) free.push(id);
  }
  await destroyAssets(free, "raw");
}

/**
 * Re-checks a film whose video is still processing. A finished replacement
 * takes over from the live video, which is removed only afterwards and only
 * when nothing else uses it; a failed replacement leaves the live video as it was.
 * Returns true when anything changed.
 */
export async function refreshProcessing(doc: VideoDoc): Promise<boolean> {
  const set: Record<string, unknown> = {};
  let release: string | null = null;

  if (doc.source && doc.source.processing === "processing") {
    const r = await checkProcessing(doc.source);
    if (r.processing !== "processing") {
      set["source.processing"] = r.processing;
      set["source.error"] = r.error;
      set["source.hls"] = r.hls;
    }
    set["source.checkedAt"] = new Date();
  }
  if (doc.pending && doc.pending.processing === "processing") {
    const r = await checkProcessing(doc.pending);
    if (r.processing === "ready") {
      set.source = { ...doc.pending, processing: r.processing, error: r.error, hls: r.hls, checkedAt: new Date() };
      set.pending = null;
      // A chosen poster frame beyond the end of the new video falls back to the automatic frame.
      if (typeof doc.posterTime === "number" && doc.posterTime > doc.pending.duration) set.posterTime = null;
      if (doc.source?.publicId && doc.source.publicId !== doc.pending.publicId) release = doc.source.publicId;
    } else {
      set["pending.processing"] = r.processing;
      set["pending.error"] = r.error;
      set["pending.checkedAt"] = new Date();
    }
  }
  if (Object.keys(set).length === 0) return false;
  await VideoModel.updateOne({ _id: doc._id }, { $set: set });
  if (release) await releaseVideos([release], doc._id);
  return Object.keys(set).some((k) => !k.endsWith("checkedAt"));
}

/** WebVTT files only: checked by content, on the server. */
export async function verifyCaptions(url: string) {
  const absolute = url.startsWith("/") ? null : url;
  if (!absolute) return; // development uploads were checked when they were saved
  try {
    const res = await fetch(absolute, { cache: "no-store", signal: AbortSignal.timeout(10000) });
    const text = (await res.text()).replace(/^\uFEFF/, "");
    if (!res.ok || !text.startsWith("WEBVTT") || text.length > 512 * 1024) throw new Error();
  } catch {
    throw new VideoRejected("The caption file is not a valid WebVTT (.vtt) file.");
  }
}
