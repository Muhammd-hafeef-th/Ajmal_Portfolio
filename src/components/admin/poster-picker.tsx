"use client";

import { useEffect, useRef, useState, type CSSProperties, type MouseEvent } from "react";
import { Img } from "@/components/ui/img";
import { discardUpload } from "@/actions/videos";
import { uploadFile } from "@/lib/upload-client";
import type { Asset, FocalPoint, VideoSource } from "@/lib/types";
import { autoPosterTime, deliveryFor, filmFrame, formatDuration, framePosterUrl } from "@/lib/video";
import { Button, Progress } from "./ui";

export type PosterValue = { poster: Asset | null; posterTime: number | null; posterFocal: FocalPoint };

/** Draws one frame of a same-origin or local video into a JPEG file. */
export async function captureFrame(url: string, time: number): Promise<File> {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  try {
    await new Promise<void>((resolve, reject) => {
      v.onloadeddata = () => resolve();
      v.onerror = () => reject(new Error("This video cannot be read in the browser."));
    });
    v.currentTime = Math.min(time, Math.max(0, (v.duration || time) - 0.1));
    await new Promise<void>((resolve) => (v.onseeked = () => resolve()));
    const scale = Math.min(1, 2400 / Math.max(v.videoWidth, v.videoHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(v.videoWidth * scale);
    canvas.height = Math.round(v.videoHeight * scale);
    canvas.getContext("2d")!.drawImage(v, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.9));
    if (!blob) throw new Error("The frame could not be captured.");
    return new File([blob], `poster-${Math.round(time * 10)}.jpg`, { type: "image/jpeg" });
  } finally {
    v.removeAttribute("src");
    v.load();
  }
}

/**
 * The film's poster: an automatic frame, a chosen frame, or a custom image,
 * with desktop and phone previews and a focal point for phone crops.
 * With Cloudinary a frame is a transformation of the video (no extra file);
 * without it (development) the frame is captured here and uploaded as an image.
 */
export function PosterPicker({
  cloudinary,
  source,
  frameUrl,
  value,
  onChange,
  onBusy,
  error,
}: {
  cloudinary: boolean;
  source: VideoSource | null;
  /** A local or same-origin copy of the video, for choosing a frame without downloading it again. */
  frameUrl: string | null;
  value: PosterValue;
  onChange: (next: Partial<PosterValue>) => void;
  /** Told while a poster image is being uploaded, so the form waits for it. */
  onBusy?: (busy: boolean) => void;
  error?: string;
}) {
  const [choosing, setChoosing] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [problem, setProblem] = useState("");
  const scrubber = useRef<HTMLVideoElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const added = useRef<string[]>([]);
  const busy = progress !== null;
  useEffect(() => onBusy?.(busy), [busy, onBusy]);

  const mode = value.poster && value.posterTime === null ? "custom" : value.posterTime !== null ? "frame" : "auto";
  const url = value.poster?.url ?? (source ? framePosterUrl(source, value.posterTime, source.duration) : null);
  const frame = filmFrame(source?.width ?? value.poster?.width ?? 16, source?.height ?? value.poster?.height ?? 9);
  const scrubSrc = frameUrl ?? (source && (source.processing === "ready" || source.provider === "local") ? deliveryFor(source).file : null);

  /** Development (no Cloudinary): frames become uploaded images. */
  async function storeFrame(time: number) {
    if (!frameUrl) return setProblem("Upload the video first.");
    setProblem("");
    setProgress(0);
    try {
      const file = await captureFrame(frameUrl, time);
      const res = await uploadFile(file, "poster", setProgress);
      added.current.push(res.publicId);
      onChange({ poster: res, posterTime: Math.round(time * 10) / 10 });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "The frame could not be used.");
    } finally {
      setProgress(null);
    }
  }

  const useAuto = () => {
    setChoosing(false);
    if (cloudinary) return onChange({ poster: null, posterTime: null });
    void storeFrame(autoPosterTime(source?.duration ?? 0));
  };
  const useCurrentFrame = () => {
    const t = scrubber.current?.currentTime ?? 0;
    setChoosing(false);
    if (cloudinary) return onChange({ poster: null, posterTime: Math.round(t * 10) / 10 });
    void storeFrame(t);
  };
  const onCustom = async (file?: File) => {
    if (!file) return;
    setProblem("");
    setProgress(0);
    try {
      const res = await uploadFile(file, "poster", setProgress);
      // A custom image uploaded earlier in this visit and replaced before saving is not kept.
      const prev = value.poster?.publicId;
      if (prev && added.current.includes(prev)) void discardUpload(prev, "poster");
      added.current.push(res.publicId);
      onChange({ poster: res, posterTime: null });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  };

  const setFocal = (e: MouseEvent<HTMLButtonElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const clamp = (n: number) => Math.round(Math.min(100, Math.max(0, n)));
    onChange({ posterFocal: { x: clamp(((e.clientX - r.left) / r.width) * 100), y: clamp(((e.clientY - r.top) / r.height) * 100) } });
  };

  const focalStyle = { "--mx": `${value.posterFocal.x}%`, "--my": `${value.posterFocal.y}%`, "--fx": `${value.posterFocal.x}%`, "--fy": `${value.posterFocal.y}%` } as CSSProperties;
  const option = (active: boolean) =>
    `border px-3 py-2 text-[13px] text-left transition-colors ${active ? "border-ink" : "border-line text-mute hover:border-ink hover:text-ink"}`;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-4">
        <figure className="w-full max-w-[420px]">
          <button
            type="button"
            onClick={setFocal}
            disabled={!url}
            aria-label="Set the focal point kept in view on desktop"
            className="relative block aspect-video w-full overflow-hidden bg-ink disabled:cursor-default"
          >
            {url ? (
              <Img
                src={url}
                alt=""
                fill
                sizes="420px"
                veil="dark"
                style={focalStyle}
                className={`focal-img ${frame.desktopFit === "cover" ? "object-cover" : "object-contain"}`}
              />
            ) : (
              <span className="absolute inset-0 grid place-items-center text-[12px] text-paper/60">The poster appears after the upload</span>
            )}
            {url && (
              <span
                aria-hidden
                className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-paper"
                style={{ left: `${value.posterFocal.x}%`, top: `${value.posterFocal.y}%` }}
              />
            )}
          </button>
          <figcaption className="mt-1.5 text-[12px] text-mute">{url ? "Desktop · click to set focus" : "Desktop"}</figcaption>
        </figure>
        <figure className="w-[132px]">
          <button
            type="button"
            onClick={setFocal}
            disabled={!url || frame.mobileFit !== "cover"}
            aria-label="Set the focal point kept in view on phones"
            className="relative block w-full overflow-hidden bg-ink disabled:cursor-default"
            style={{ aspectRatio: frame.mobileRatio }}
          >
            {url && (
              <Img
                src={url}
                alt=""
                fill
                sizes="140px"
                veil="dark"
                style={focalStyle}
                className={`focal-img ${frame.mobileFit === "cover" ? "object-cover" : "object-contain"}`}
              />
            )}
            {url && frame.mobileFit === "cover" && (
              <span
                aria-hidden
                className="absolute h-4 w-4 -translate-x-1/2 -translate-y-1/2 rounded-full border border-paper"
                style={{ left: `${value.posterFocal.x}%`, top: `${value.posterFocal.y}%` }}
              />
            )}
          </button>
          <figcaption className="mt-1.5 text-[12px] text-mute">{frame.mobileFit === "cover" ? "Phone · tap to set focus" : "Phone"}</figcaption>
        </figure>
      </div>

      <div className="flex flex-wrap gap-2" role="group" aria-label="Poster">
        <button type="button" aria-pressed={mode === "auto"} className={option(mode === "auto")} onClick={useAuto} disabled={!source}>
          Automatic frame
        </button>
        <button type="button" aria-pressed={mode === "frame" || choosing} className={option(mode === "frame" || choosing)} onClick={() => setChoosing((c) => !c)} disabled={!scrubSrc}>
          {mode === "frame" && value.posterTime !== null ? `Frame at ${formatDuration(value.posterTime)}` : "Choose a frame"}
        </button>
        <button type="button" aria-pressed={mode === "custom"} className={option(mode === "custom")} onClick={() => input.current?.click()}>
          {mode === "custom" ? "Replace custom image" : "Custom image"}
        </button>
      </div>

      {choosing && scrubSrc && (
        <div className="max-w-[560px] space-y-3">
          <div className="relative aspect-video bg-ink">
            <video ref={scrubber} src={scrubSrc} className="absolute inset-0 h-full w-full" controls muted playsInline preload="metadata" />
          </div>
          <p className="text-[12px] text-mute">Move to the moment you want, pause, then use the frame.</p>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={useCurrentFrame}>
              Use this frame
            </Button>
            <Button variant="ghost" onClick={() => setChoosing(false)}>
              Cancel
            </Button>
          </div>
        </div>
      )}

      {progress !== null && (
        <div className="max-w-[420px]">
          <Progress value={progress} />
        </div>
      )}
      <p className={`text-[12px] ${problem || error ? "text-red-700" : "text-mute"}`}>
        {problem ||
          error ||
          (mode === "auto"
            ? "A frame a few seconds in is used, so a fade from black is never the poster."
            : mode === "custom"
              ? "Your own image. JPG, PNG or WebP, ideally the same proportions as the video."
              : "The chosen frame of the video.")}
      </p>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" onChange={(e) => onCustom(e.target.files?.[0])} />
    </div>
  );
}
