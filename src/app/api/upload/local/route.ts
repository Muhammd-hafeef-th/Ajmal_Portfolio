import { NextResponse } from "next/server";
import { randomUUID } from "node:crypto";
import { createWriteStream } from "node:fs";
import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { auth } from "@/auth";
import { localUploadsEnabled, videoMaxBytes } from "@/lib/env";

const IMAGE_TYPES: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};
const TYPES: Record<string, Record<string, string>> = {
  image: IMAGE_TYPES,
  poster: IMAGE_TYPES,
  raw: { "application/pdf": "pdf" },
  caption: { "text/vtt": "vtt" },
};
const VIDEO_TYPES: Record<string, string> = {
  "video/mp4": "mp4",
  "video/webm": "webm",
  "video/quicktime": "mov",
  "video/x-m4v": "m4v",
};
const MAX_BYTES = 30 * 1024 * 1024;

const dir = () => path.join(process.cwd(), "public", "uploads");

/**
 * Development-only upload target used when Cloudinary is not configured.
 * Images, PDFs and captions arrive as form data; videos arrive as the raw
 * request body and are streamed to disk, never held in memory.
 */
export async function POST(req: Request) {
  if (!localUploadsEnabled) return NextResponse.json({ error: "Not available" }, { status: 404 });
  const session = await auth();
  if (!session?.user?.id) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const contentType = req.headers.get("content-type") ?? "";
  if (!contentType.startsWith("multipart/form-data")) return saveVideo(req, contentType.split(";")[0].trim());

  const form = await req.formData();
  const file = form.get("file");
  const kind = String(form.get("kind") ?? "image");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file" }, { status: 400 });
  // Captions are often sent without a type; recognise them by name and content.
  const type = kind === "caption" && /\.vtt$/i.test(file.name) ? "text/vtt" : file.type;
  const ext = (TYPES[kind] ?? IMAGE_TYPES)[type];
  if (!ext) return NextResponse.json({ error: "Unsupported file type" }, { status: 415 });
  if (file.size > MAX_BYTES) return NextResponse.json({ error: "File is too large" }, { status: 413 });

  const name = `${randomUUID()}.${ext}`;
  await mkdir(dir(), { recursive: true });
  await writeFile(path.join(dir(), name), Buffer.from(await file.arrayBuffer()));
  return NextResponse.json({ secure_url: `/uploads/${name}`, public_id: "" });
}

async function saveVideo(req: Request, type: string) {
  const ext = VIDEO_TYPES[type];
  if (!ext) return NextResponse.json({ error: { message: "Use an MP4, MOV or WebM video." } }, { status: 415 });
  const declared = Number(req.headers.get("content-length") || 0);
  if (declared > videoMaxBytes) return NextResponse.json({ error: { message: "File size too large." } }, { status: 413 });
  if (!req.body) return NextResponse.json({ error: { message: "No file" } }, { status: 400 });

  const name = `${randomUUID()}.${ext}`;
  const target = path.join(dir(), name);
  await mkdir(dir(), { recursive: true });
  const out = createWriteStream(target);
  let bytes = 0;
  try {
    const reader = req.body.getReader();
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > videoMaxBytes) throw new Error("too-large");
      if (!out.write(value)) await new Promise<void>((r) => out.once("drain", () => r()));
    }
    await new Promise<void>((resolve, reject) => out.end(() => resolve()).once("error", reject));
  } catch (err) {
    out.destroy();
    await rm(target, { force: true });
    const tooLarge = err instanceof Error && err.message === "too-large";
    return NextResponse.json(
      { error: { message: tooLarge ? "File size too large." : "Upload interrupted." } },
      { status: tooLarge ? 413 : 400 },
    );
  }
  return NextResponse.json({ secure_url: `/uploads/${name}`, public_id: "", bytes, format: ext, resource_type: "video", done: true });
}
