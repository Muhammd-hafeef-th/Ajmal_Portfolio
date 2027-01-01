/** Shared (client + server) helpers for media URLs. */

export function isCloudinary(url: string) {
  return url.startsWith("https://res.cloudinary.com/");
}

/**
 * Insert Cloudinary delivery transformations: automatic format (AVIF/WebP),
 * automatic quality, and a width limit. Non-Cloudinary URLs are returned as-is.
 */
export function cloudinaryUrl(url: string, width: number, quality: number | "auto" = "auto") {
  if (!isCloudinary(url)) return url;
  const q = quality === "auto" ? "q_auto:good" : `q_${quality}`;
  // A video frame used as a poster (…/video/upload/so_4/…jpg): pick the frame first, then resize it.
  return url.replace(/\/upload\/((?:so_[\d.]+\/)?)/, `/upload/$1f_auto,${q},c_limit,w_${width}/`);
}

/** An absolute-or-root URL suitable for metadata (favicons, Open Graph). */
export function assetUrl(url: string, width: number) {
  return isCloudinary(url) ? cloudinaryUrl(url, width) : url;
}
