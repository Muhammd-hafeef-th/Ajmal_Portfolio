"use client";

import { VIDEO_FORMATS, VIDEO_MIME_TYPES } from "./video";

/** What the browser could read from the chosen file before uploading it. */
export type LocalVideoInfo = { width: number; height: number; duration: number };

export type VideoUploadResult = {
  provider: "cloudinary" | "local";
  publicId: string;
  url: string;
  bytes: number;
  format: string;
};

export type UploadProgress = { loaded: number; total: number };

export class UploadError extends Error {
  constructor(
    message: string,
    /** Shown to the administrator under "Technical details". */
    public detail = "",
    /** False when retrying cannot help (wrong format, too large). */
    public retryable = true,
  ) {
    super(message);
  }
}

const extOf = (name: string) => name.split(".").pop()?.toLowerCase() ?? "";

/** Checks done before anything is uploaded. */
export function checkVideoFile(file: File, maxBytes: number) {
  const ext = extOf(file.name);
  if (!VIDEO_MIME_TYPES.includes(file.type) && !(VIDEO_FORMATS as readonly string[]).includes(ext)) {
    throw new UploadError("Choose an MP4, MOV or WebM video.", `type “${file.type || "unknown"}”, extension “${ext}”`, false);
  }
  if (file.size > maxBytes) {
    const mb = Math.round(maxBytes / 1024 / 1024);
    throw new UploadError(
      `This video is larger than ${mb} MB, the most your Cloudinary plan accepts. Export a smaller version (for example 1080p, H.264, around 10–15 Mbit/s) and try again.`,
      `${file.size} bytes`,
      false,
    );
  }
}

/**
 * Reads the size, length and orientation of a local video without loading it
 * all: the browser fetches only the metadata from the object URL.
 */
export function readVideoInfo(url: string): Promise<LocalVideoInfo | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    const done = (info: LocalVideoInfo | null) => {
      v.removeAttribute("src");
      v.load();
      resolve(info);
    };
    const timer = setTimeout(() => done(null), 15000);
    v.onloadedmetadata = () => {
      clearTimeout(timer);
      done({ width: v.videoWidth, height: v.videoHeight, duration: Number.isFinite(v.duration) ? v.duration : 0 });
    };
    v.onerror = () => {
      clearTimeout(timer);
      done(null);
    };
    v.src = url;
  });
}

/** Explains a failed upload to a non-technical administrator. */
function explain(status: number, message: string, from: "site" | "upload" = "upload") {
  if (status === 401 && from === "site") return new UploadError("Your session has expired. Sign in again, then retry.", message, false);
  if (status === 401 || /stale request|signature/i.test(message)) return new UploadError("The upload permission expired.", message);
  if (/file size too large|too large/i.test(message) || status === 413) {
    return new UploadError("This video is larger than your Cloudinary plan accepts.", message, false);
  }
  if (status === 420 || status === 429 || /limit|quota|exceeded/i.test(message)) {
    return new UploadError(
      "Your Cloudinary account has reached a plan limit (storage, monthly usage or upload rate). Free some space or upgrade the plan, then retry.",
      message,
    );
  }
  if (/format|invalid video|unsupported/i.test(message)) {
    return new UploadError("Cloudinary could not read this file as a video. Try exporting it again as MP4 (H.264).", message, false);
  }
  return new UploadError(status ? "The upload did not finish." : "The connection was interrupted.", message || `HTTP ${status}`);
}

type Sign = { provider: "cloudinary" | "local"; url: string; fields: Record<string, string | number>; maxBytes: number; chunkBytes: number };

async function sign(): Promise<Sign> {
  const res = await fetch("/api/upload/sign", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ kind: "video" }),
  });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw explain(res.status, body.error || "Upload is not available.", "site");
  return body as Sign;
}

const wait = (ms: number, signal: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    const t = setTimeout(resolve, ms);
    signal.addEventListener("abort", () => (clearTimeout(t), reject(new DOMException("Cancelled", "AbortError"))), { once: true });
  });

const online = (signal: AbortSignal) =>
  navigator.onLine
    ? Promise.resolve()
    : new Promise<void>((resolve, reject) => {
        window.addEventListener("online", () => resolve(), { once: true });
        signal.addEventListener("abort", () => reject(new DOMException("Cancelled", "AbortError")), { once: true });
      });

function send(
  url: string,
  body: XMLHttpRequestBodyInit,
  headers: Record<string, string>,
  signal: AbortSignal,
  onProgress: (loaded: number) => void,
): Promise<Record<string, unknown>> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    for (const [k, v] of Object.entries(headers)) xhr.setRequestHeader(k, v);
    xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded);
    xhr.onload = () => {
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(xhr.responseText);
      } catch {}
      if (xhr.status >= 200 && xhr.status < 300) return resolve(json);
      const err = json.error as { message?: string } | string | undefined;
      reject(explain(xhr.status, (typeof err === "string" ? err : err?.message) || ""));
    };
    xhr.onerror = () => reject(explain(0, "Network error"));
    xhr.ontimeout = () => reject(explain(0, "Timed out"));
    signal.addEventListener("abort", () => xhr.abort(), { once: true });
    xhr.onabort = () => reject(new DOMException("Cancelled", "AbortError"));
    xhr.send(body);
  });
}

/**
 * One video upload: straight from the browser to Cloudinary in 6 MB chunks
 * (or to the development server without Cloudinary). Progress is the real
 * number of bytes sent. A failed chunk is retried with a growing pause, the
 * upload waits while the device is offline, and `retry()` after a failure
 * continues from the first chunk that did not arrive.
 */
export class VideoUpload {
  private controller = new AbortController();
  private signed: Sign | null = null;
  private signedAt = 0;
  private uploadId = crypto.randomUUID();
  private nextChunk = 0;

  constructor(
    public readonly file: File,
    private onProgress: (p: UploadProgress) => void,
  ) {}

  cancel() {
    this.controller.abort();
  }

  get cancelled() {
    return this.controller.signal.aborted;
  }

  async run(): Promise<VideoUploadResult> {
    if (this.cancelled) this.controller = new AbortController();
    const signal = this.controller.signal;
    // Signatures last an hour; start over with a fresh one if this one is close to expiring.
    if (!this.signed || Date.now() - this.signedAt > 50 * 60 * 1000) {
      this.signed = await sign();
      this.signedAt = Date.now();
      this.uploadId = crypto.randomUUID();
      this.nextChunk = 0;
    }
    checkVideoFile(this.file, this.signed.maxBytes);
    const s = this.signed;
    const total = this.file.size;

    if (s.provider === "local") {
      const res = await send(s.url, this.file, { "content-type": this.file.type || "video/mp4" }, signal, (loaded) =>
        this.onProgress({ loaded, total }),
      );
      this.onProgress({ loaded: total, total });
      return { provider: "local", publicId: "", url: String(res.secure_url), bytes: Number(res.bytes) || total, format: String(res.format || extOf(this.file.name)) };
    }

    const size = s.chunkBytes || total;
    const chunks = Math.max(1, Math.ceil(total / size));
    let response: Record<string, unknown> = {};
    for (let i = this.nextChunk; i < chunks; i++) {
      const start = i * size;
      const end = Math.min(total, start + size);
      const form = new FormData();
      for (const [k, v] of Object.entries(s.fields)) form.append(k, String(v));
      form.append("file", this.file.slice(start, end), this.file.name);
      const headers: Record<string, string> =
        chunks > 1 ? { "X-Unique-Upload-Id": this.uploadId, "Content-Range": `bytes ${start}-${end - 1}/${total}` } : {};
      for (let attempt = 0; ; attempt++) {
        try {
          await online(signal);
          response = await send(s.url, form, headers, signal, (loaded) => this.onProgress({ loaded: start + loaded, total }));
          break;
        } catch (err) {
          if (err instanceof DOMException && err.name === "AbortError") throw err;
          if (err instanceof UploadError && !err.retryable) throw err;
          // An expired signature: retry() starts again with a new one.
          if (err instanceof UploadError && /stale request|signature/i.test(err.detail)) {
            this.signed = null;
            throw err;
          }
          if (attempt >= 3) {
            this.nextChunk = i; // retry() continues from here
            throw err;
          }
          await wait(1000 * 2 ** attempt, signal);
        }
      }
      this.nextChunk = i + 1;
      this.onProgress({ loaded: end, total });
    }
    if (!response.public_id) throw new UploadError("The upload did not finish.", "No public_id in the final response");
    return {
      provider: "cloudinary",
      publicId: String(response.public_id),
      url: String(response.secure_url),
      bytes: Number(response.bytes) || total,
      format: String(response.format || ""),
    };
  }
}
