"use client";

import type { Asset } from "./types";

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];
const MAX_IMAGE_BYTES = 30 * 1024 * 1024;
const MAX_PDF_BYTES = 10 * 1024 * 1024;
const MAX_CAPTION_BYTES = 512 * 1024;
/** Cloudinary's free plan accepts images up to 10 MB; larger files are resized first. */
const COMPRESS_ABOVE = 9.5 * 1024 * 1024;
const MAX_EDGE = 4096;

export type UploadResult = Asset & { publicId: string };

async function imageSize(file: Blob): Promise<{ width: number; height: number }> {
  try {
    const bmp = await createImageBitmap(file);
    const size = { width: bmp.width, height: bmp.height };
    bmp.close();
    return size;
  } catch {
    return { width: 0, height: 0 };
  }
}

async function shrink(file: File): Promise<File> {
  if (file.size <= COMPRESS_ABOVE || file.type === "image/avif") return file;
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * scale);
  canvas.height = Math.round(bmp.height * scale);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  for (const q of [0.92, 0.85, 0.78]) {
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", q));
    if (blob && blob.size <= COMPRESS_ABOVE) {
      return new File([blob], file.name.replace(/\.\w+$/, ".jpg"), { type: "image/jpeg" });
    }
  }
  throw new Error("This image is too large even after resizing.");
}

/**
 * Upload a file with progress. With Cloudinary the browser uploads directly
 * using a short-lived signature from /api/upload/sign.
 */
export async function uploadFile(
  input: File,
  kind: "image" | "raw" | "poster" | "caption",
  onProgress?: (fraction: number) => void,
): Promise<UploadResult> {
  const isImage = kind === "image" || kind === "poster";
  if (isImage) {
    if (!IMAGE_TYPES.includes(input.type)) throw new Error("Use JPG, PNG, WebP or AVIF images.");
    if (input.size > MAX_IMAGE_BYTES) throw new Error("Images must be under 30 MB.");
  } else if (kind === "caption") {
    if (!/\.vtt$/i.test(input.name)) throw new Error("Captions must be a WebVTT (.vtt) file.");
    if (input.size > MAX_CAPTION_BYTES) throw new Error("Caption files must be under 512 KB.");
  } else {
    if (input.type !== "application/pdf") throw new Error("Please upload a PDF.");
    if (input.size > MAX_PDF_BYTES) throw new Error("PDFs must be under 10 MB.");
  }

  const file = isImage ? await shrink(input) : input;
  const size = isImage ? await imageSize(file) : { width: 0, height: 0 };

  const signRes = await fetch("/api/upload/sign", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind }),
  });
  const sign = await signRes.json();
  if (!signRes.ok) throw new Error(sign.error || "Upload is not available.");

  const form = new FormData();
  for (const [k, v] of Object.entries(sign.fields as Record<string, string | number>)) form.append(k, String(v));
  form.append("file", file);

  const res = await new Promise<Record<string, unknown>>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", sign.url);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress?.(e.loaded / e.total);
    xhr.onload = () => {
      let body: Record<string, unknown> = {};
      try {
        body = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) resolve(body);
      else {
        const err = body.error as { message?: string } | string | undefined;
        reject(new Error((typeof err === "string" ? err : err?.message) || "Upload failed."));
      }
    };
    xhr.onerror = () => reject(new Error("Network error during upload."));
    xhr.send(form);
  });

  onProgress?.(1);
  return {
    url: String(res.secure_url),
    publicId: String(res.public_id ?? ""),
    width: Number(res.width) || size.width,
    height: Number(res.height) || size.height,
  };
}
