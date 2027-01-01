import "server-only";
import { v2 as cloudinary } from "cloudinary";
import { cloudinaryEnabled, env, siteUrl, videoMaxBytes, videoStreamingEnabled } from "./env";
import { VIDEO_FORMATS, VIDEO_HLS_TRANSFORM, VIDEO_MP4_TRANSFORM } from "./video";

if (cloudinaryEnabled) {
  cloudinary.config({
    cloud_name: env.cloudinary.cloudName,
    api_key: env.cloudinary.apiKey,
    api_secret: env.cloudinary.apiSecret,
    secure: true,
  });
}

export { cloudinary };

/**
 * What an admin may upload, and where it goes. Each kind has its own folder
 * inside the project's Cloudinary folder and a fixed list of formats; both
 * are part of the signature, so a signed request cannot be reused to store
 * anything else (SVG and other active content included) or anywhere else.
 */
export const UPLOAD_KINDS = ["image", "raw", "poster", "video", "caption"] as const;
export type UploadKind = (typeof UPLOAD_KINDS)[number];

export type ResourceType = "image" | "raw" | "video";

const KIND: Record<UploadKind, { resource: ResourceType; folder: string; formats?: string }> = {
  image: { resource: "image", folder: "images", formats: "jpg,png,webp,avif" },
  raw: { resource: "raw", folder: "files" },
  poster: { resource: "image", folder: "video-posters", formats: "jpg,png,webp,avif" },
  video: { resource: "video", folder: "videos", formats: VIDEO_FORMATS.join(",") },
  caption: { resource: "raw", folder: "video-captions" },
};

export const folderFor = (kind: UploadKind) => `${env.cloudinary.folder}/${KIND[kind].folder}`;

/** The delivery versions Cloudinary prepares in the background right after a video upload. */
export function videoEager() {
  const mp4 = `${VIDEO_MP4_TRANSFORM}/mp4`;
  return videoStreamingEnabled ? `${VIDEO_HLS_TRANSFORM}/m3u8|${mp4}` : mp4;
}

/** Cloudinary calls this when the background versions are ready (only on a public https site). */
export function videoNotificationUrl() {
  const url = siteUrl();
  return url.startsWith("https://") && !/localhost|127\.0\.0\.1/.test(url) ? `${url}/api/videos/notify` : null;
}

export function signUpload(kind: UploadKind) {
  const timestamp = Math.round(Date.now() / 1000);
  const { resource, formats } = KIND[kind];
  const params: Record<string, string | number> = { folder: folderFor(kind), timestamp };
  if (formats) params.allowed_formats = formats;
  if (kind === "video") {
    params.eager = videoEager();
    params.eager_async = "true";
    const notify = videoNotificationUrl();
    if (notify) params.eager_notification_url = notify;
  }
  const signature = cloudinary.utils.api_sign_request(params, env.cloudinary.apiSecret);
  return {
    url: `https://api.cloudinary.com/v1_1/${env.cloudinary.cloudName}/${resource}/upload`,
    fields: { ...params, api_key: env.cloudinary.apiKey, signature },
    ...(kind === "video" ? { maxBytes: videoMaxBytes, chunkBytes: 6 * 1024 * 1024 } : {}),
  };
}

/** True for a public ID inside this site's Cloudinary folder (never anything else in the account). */
export function ownsPublicId(publicId: string, kind?: UploadKind) {
  const prefix = kind ? `${folderFor(kind)}/` : `${env.cloudinary.folder}/`;
  return Boolean(publicId) && publicId.startsWith(prefix) && !publicId.includes("..");
}

/** Best-effort removal of assets that are no longer referenced. */
export async function destroyAssets(publicIds: string[], kind: ResourceType = "image") {
  if (!cloudinaryEnabled) return;
  const ids = publicIds.filter((id) => ownsPublicId(id));
  await Promise.allSettled(
    ids.map((id) => cloudinary.uploader.destroy(id, { resource_type: kind, invalidate: true })),
  );
}
