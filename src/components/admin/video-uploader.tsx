"use client";

import { useEffect, useRef, useState } from "react";
import { discardUpload, inspectUpload, uploadStage } from "@/actions/videos";
import type { VideoSource } from "@/lib/types";
import { deliveryFor, formatBytes, formatDuration, orientationOf } from "@/lib/video";
import { UploadError, VideoUpload, checkVideoFile, readVideoInfo, type LocalVideoInfo } from "@/lib/video-upload-client";
import { cloudinaryUrl, isCloudinary } from "@/lib/media";
import { Button, Progress } from "./ui";

/** What the form needs to know about a new upload. */
export type NewUpload = {
  claim: { provider: "cloudinary" | "local"; publicId: string; url: string; width: number; height: number; duration: number; bytes: number; format: string };
  /** Facts confirmed by Cloudinary (or the browser, for development uploads). */
  source: VideoSource;
  /** The local file, for choosing a poster frame without downloading anything. */
  previewUrl: string;
  /** The chosen file's name. */
  name: string;
};

type View =
  | { stage: "idle" }
  | { stage: "preparing" }
  | { stage: "uploading"; loaded: number; total: number; offline: boolean }
  | { stage: "processing" | "thumbnail" | "ready"; result: NewUpload }
  | { stage: "failed"; error: UploadError };

const LIMIT_HINT = "MP4, MOV or WebM · up to 100 MB on the current Cloudinary plan";

function Facts({ width, height, duration, bytes, format }: { width: number; height: number; duration: number; bytes: number; format?: string }) {
  const o = orientationOf(width, height);
  return (
    <p className="text-[12px] tabular-nums text-mute">
      {[
        width && height ? `${width} × ${height}` : "",
        width && height ? o[0].toUpperCase() + o.slice(1) : "",
        duration ? formatDuration(duration) : "",
        bytes ? formatBytes(bytes) : "",
        format ? format.toUpperCase() : "",
      ]
        .filter(Boolean)
        .join(" · ")}
    </p>
  );
}

export function VideoUploader({
  current,
  pending,
  posterUrl,
  onUploaded,
  onBusy,
  error,
}: {
  /** The live video of a saved film. */
  current: VideoSource | null;
  /** A saved replacement that is still processing. */
  pending: VideoSource | null;
  posterUrl: string | null;
  onUploaded: (upload: NewUpload | null) => void;
  onBusy: (busy: boolean) => void;
  error?: string;
}) {
  const [view, setView] = useState<View>({ stage: "idle" });
  const [file, setFile] = useState<{ file: File; url: string; info: LocalVideoInfo | null } | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [showDetail, setShowDetail] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const job = useRef<VideoUpload | null>(null);
  const uploaded = useRef<NewUpload | null>(null);

  const busy = view.stage === "preparing" || view.stage === "uploading";
  useEffect(() => onBusy(busy), [busy, onBusy]);

  // Release the local preview when it is no longer shown.
  useEffect(() => () => {
    if (file) URL.revokeObjectURL(file.url);
  }, [file]);
  useEffect(() => () => job.current?.cancel(), []);

  // After the transfer: wait for Cloudinary to prepare the video, then the poster frame.
  const result = view.stage === "processing" || view.stage === "thumbnail" ? view.result : null;
  useEffect(() => {
    if (!result) return;
    let stop = false;
    const tick = async () => {
      if (stop) return;
      const res = await uploadStage(result.source.publicId, result.source.version, result.source.duration);
      if (stop) return;
      if (!res.ok) return void (timer = window.setTimeout(tick, 8000));
      if (res.data.stage === "failed") {
        setView({ stage: "failed", error: new UploadError("Cloudinary could not prepare this video. Try exporting it again as MP4 (H.264).", res.data.error, false) });
        return;
      }
      const next = { ...result, source: { ...result.source, processing: res.data.stage === "ready" ? ("ready" as const) : ("processing" as const), hls: res.data.hls } };
      uploaded.current = next;
      onUploaded(next);
      if (res.data.stage === "ready") setView({ stage: "ready", result: next });
      else {
        setView({ stage: res.data.stage, result: next });
        timer = window.setTimeout(tick, 5000);
      }
    };
    let timer = window.setTimeout(tick, 3000);
    return () => {
      stop = true;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- restart only for a new upload
  }, [result?.source.publicId]);

  async function begin(f: File) {
    if (busy) return; // one upload at a time
    setShowDetail(false);
    // Choosing the same file again does not upload it twice.
    const prev = uploaded.current;
    if (prev && file && file.file.name === f.name && file.file.size === f.size && file.file.lastModified === f.lastModified) return;
    try {
      checkVideoFile(f, Number.POSITIVE_INFINITY);
    } catch (e) {
      return setView({ stage: "failed", error: e as UploadError });
    }
    if (prev?.source.publicId) void discardUpload(prev.source.publicId, "video");
    uploaded.current = null;
    onUploaded(null);

    const url = URL.createObjectURL(f);
    setView({ stage: "preparing" });
    const info = await readVideoInfo(url);
    setFile({ file: f, url, info });
    job.current = new VideoUpload(f, ({ loaded, total }) =>
      setView((v) => (v.stage === "uploading" || v.stage === "preparing" ? { stage: "uploading", loaded, total, offline: !navigator.onLine } : v)),
    );
    await transfer(f, url, info);
  }

  async function transfer(f: File, url: string, info: LocalVideoInfo | null) {
    const upload = job.current;
    if (!upload) return;
    setView({ stage: "uploading", loaded: 0, total: f.size, offline: !navigator.onLine });
    try {
      const done = await upload.run();
      setView({ stage: "preparing" });
      const claim = {
        provider: done.provider,
        publicId: done.publicId,
        url: done.url,
        width: info?.width ?? 0,
        height: info?.height ?? 0,
        duration: info?.duration ?? 0,
        bytes: done.bytes,
        format: done.format,
      };
      const res = await inspectUpload(claim);
      if (!res.ok) return setView({ stage: "failed", error: new UploadError(res.error, "", false) });
      const next: NewUpload = { claim, source: res.data.source, previewUrl: url, name: f.name };
      uploaded.current = next;
      onUploaded(next);
      setView(res.data.stage === "ready" ? { stage: "ready", result: next } : { stage: "processing", result: next });
    } catch (e) {
      if (e instanceof DOMException && e.name === "AbortError") return setView({ stage: "idle" });
      setView({ stage: "failed", error: e instanceof UploadError ? e : new UploadError("The upload did not finish.", String(e)) });
    }
  }

  const cancel = () => {
    job.current?.cancel();
    job.current = null;
    setFile(null);
    setView({ stage: "idle" });
  };
  const retry = () => file && job.current && transfer(file.file, file.url, file.info);
  const choose = () => input.current?.click();

  const live = !file ? (pending ?? current) : null;
  const status =
    view.stage === "preparing"
      ? "Preparing video…"
      : view.stage === "uploading"
        ? view.offline
          ? `Waiting for the connection — ${Math.floor((view.loaded / view.total) * 100)}% sent`
          : `Uploading — ${Math.floor((view.loaded / view.total) * 100)}%`
        : view.stage === "processing"
          ? "Processing video…"
          : view.stage === "thumbnail"
            ? "Generating thumbnail…"
            : view.stage === "ready"
              ? "Ready to publish."
              : "";

  return (
    <div data-video-uploader={view.stage}>
      {/* The current (or processing) video of a saved film. */}
      {live && !file && (
        <div className="mb-5 space-y-3">
          <div className="relative aspect-video w-full max-w-[560px] overflow-hidden bg-ink">
            {/* Admin preview only: nothing is downloaded until play is pressed. */}
            <video
              key={live.publicId || live.url}
              className="absolute inset-0 h-full w-full"
              controls
              playsInline
              preload="none"
              poster={posterUrl ? (isCloudinary(posterUrl) ? cloudinaryUrl(posterUrl, 1120) : posterUrl) : undefined}
              src={live.processing === "ready" || live.provider === "local" ? deliveryFor(live).file : undefined}
            />
          </div>
          <Facts {...live} />
          {pending && (
            <p className="text-[13px]" aria-live="polite">
              {pending.processing === "failed"
                ? `The replacement could not be prepared${pending.error ? ` (${pending.error})` : ""}. The previous video is still online.`
                : "The replacement is processing. The previous video stays online until it is ready."}
            </p>
          )}
          {!pending && current?.processing === "processing" && <p className="text-[13px] text-mute">Processing video… It appears on the website when it is ready.</p>}
          {!pending && current?.processing === "failed" && <p className="text-[13px] text-red-700">{current.error || "Cloudinary could not prepare this video."}</p>}
          <Button variant="secondary" onClick={choose} disabled={busy}>
            Replace video
          </Button>
        </div>
      )}

      {!live && !file && (
        <div
          role="button"
          tabIndex={0}
          onClick={choose}
          onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && (e.preventDefault(), choose())}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            const f = e.dataTransfer.files[0];
            if (f) void begin(f);
          }}
          className={`flex min-h-40 cursor-pointer flex-col items-center justify-center border border-dashed px-6 py-10 text-center transition-colors ${
            dragOver ? "border-ink bg-soft" : error ? "border-red-700" : "border-line hover:border-ink"
          }`}
        >
          <span className="text-[14px]">Add a video</span>
          <span className="mt-1 text-[12px] text-mute">Drop a file here or tap to choose · {LIMIT_HINT}</span>
        </div>
      )}

      {file && (
        <div className="space-y-3">
          <div className="relative aspect-video w-full max-w-[560px] overflow-hidden bg-ink">
            {/* The chosen file, played from this device (no download). */}
            <video key={file.url} src={file.url} className="absolute inset-0 h-full w-full" controls playsInline muted preload="metadata" />
          </div>
          <p className="truncate text-[13px]">{file.file.name}</p>
          <Facts
            width={file.info?.width ?? 0}
            height={file.info?.height ?? 0}
            duration={file.info?.duration ?? 0}
            bytes={file.file.size}
            format={file.file.name.split(".").pop()}
          />
          {!file.info && <p className="text-[12px] text-mute">This browser cannot preview the file; it can still be uploaded.</p>}
        </div>
      )}

      {view.stage !== "idle" && (
        <div className="mt-4 max-w-[560px] space-y-2" aria-live="polite">
          {status && (
            <p className="flex justify-between gap-4 text-[13px]" data-upload-status>
              <span>{status}</span>
              {view.stage === "uploading" && (
                <span className="tabular-nums text-mute">
                  {formatBytes(view.loaded)} / {formatBytes(view.total)}
                </span>
              )}
            </p>
          )}
          {view.stage === "uploading" && <Progress value={view.loaded / view.total} />}
          {(view.stage === "preparing" || view.stage === "processing" || view.stage === "thumbnail") && <div className="progress-indeterminate" role="progressbar" aria-label={status} />}
          {view.stage === "failed" && (
            <div role="alert" className="space-y-2">
              <p className="text-[13px] text-red-700">{view.error.message}</p>
              {view.error.detail && (
                <button type="button" className="text-[12px] text-mute underline underline-offset-4" onClick={() => setShowDetail((s) => !s)}>
                  {showDetail ? "Hide technical details" : "Technical details"}
                </button>
              )}
              {showDetail && <p className="break-all text-[12px] text-mute">{view.error.detail}</p>}
            </div>
          )}
          <div className="flex flex-wrap gap-2 pt-1">
            {busy && (
              <Button variant="secondary" onClick={cancel}>
                Cancel upload
              </Button>
            )}
            {view.stage === "failed" && view.error.retryable && file && (
              <Button variant="secondary" onClick={retry}>
                Retry
              </Button>
            )}
            {!busy && (
              <Button variant="ghost" onClick={choose}>
                Choose another file
              </Button>
            )}
          </div>
        </div>
      )}
      {error && view.stage === "idle" && <p className="mt-2 text-[12px] text-red-700">{error}</p>}

      <input
        ref={input}
        type="file"
        accept="video/mp4,video/quicktime,video/webm,video/x-m4v,.mp4,.mov,.webm,.m4v"
        className="hidden"
        data-video-input
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void begin(f);
        }}
      />
    </div>
  );
}
