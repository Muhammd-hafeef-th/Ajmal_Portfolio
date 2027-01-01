import "server-only";

export const env = {
  mongoUri: process.env.MONGODB_URI ?? "",
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME ?? "",
    apiKey: process.env.CLOUDINARY_API_KEY ?? "",
    apiSecret: process.env.CLOUDINARY_API_SECRET ?? "",
    folder: process.env.CLOUDINARY_FOLDER || "ajmal-portfolio",
  },
};

/**
 * The largest video accepted for upload. Cloudinary's Free plan accepts
 * videos up to 100 MB (verified with the account's usage API); raise this
 * only after upgrading the plan.
 */
export const videoMaxBytes = Math.round((Number(process.env.VIDEO_MAX_MB) || 100) * 1024 * 1024);

/**
 * Adaptive (HLS) streaming versions are prepared for every upload unless
 * VIDEO_STREAMING=off, which keeps only the MP4 version (fewer transformation credits).
 */
export const videoStreamingEnabled = process.env.VIDEO_STREAMING !== "off";

export const cloudinaryEnabled = Boolean(
  env.cloudinary.cloudName && env.cloudinary.apiKey && env.cloudinary.apiSecret,
);

/**
 * Local disk uploads are a development convenience for working without a
 * Cloudinary account. They are never used on Vercel (read-only filesystem).
 */
export const localUploadsEnabled =
  !cloudinaryEnabled &&
  (process.env.NODE_ENV !== "production" || process.env.ALLOW_LOCAL_UPLOADS === "true") &&
  !process.env.VERCEL;

export function siteUrl() {
  const url =
    process.env.NEXT_PUBLIC_SITE_URL ||
    (process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : "http://localhost:3000");
  return url.replace(/\/$/, "");
}
