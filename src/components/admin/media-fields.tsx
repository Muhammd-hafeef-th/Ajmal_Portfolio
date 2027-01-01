"use client";

import { useRef, useState } from "react";
import { ArrowUpRight } from "@/components/site/icons";
import { Img } from "@/components/ui/img";
import { uploadFile } from "@/lib/upload-client";
import type { Asset } from "@/lib/types";
import { Button, Progress } from "./ui";

/** One image (portrait, hero, logo, favicon) with upload, replace and remove. */
export function SingleImageField({
  label,
  hint,
  value,
  onChange,
  ratio = "4 / 3",
  contain = false,
}: {
  label: string;
  hint?: string;
  value: Asset | null;
  onChange: (v: Asset | null) => void;
  ratio?: string;
  contain?: boolean;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function onFile(file?: File) {
    if (!file) return;
    setError("");
    setProgress(0);
    try {
      const res = await uploadFile(file, "image", setProgress);
      onChange(res);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <span className="mb-1.5 block text-[12px] text-mute">{label}</span>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div
          className={`relative w-full max-w-[260px] overflow-hidden border border-line ${contain ? "bg-soft" : "bg-soft"}`}
          style={{ aspectRatio: ratio }}
        >
          {value ? (
            <Img src={value.url} alt="" fill sizes="260px" className={contain ? "object-contain p-3" : "object-cover"} />
          ) : (
            <span className="absolute inset-0 grid place-items-center text-[12px] text-mute">No image</span>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => input.current?.click()} disabled={progress !== null}>
            {value ? "Replace" : "Upload"}
          </Button>
          {value && (
            <Button variant="danger" onClick={() => onChange(null)} disabled={progress !== null}>
              Remove
            </Button>
          )}
        </div>
      </div>
      {progress !== null && (
        <div className="mt-3 max-w-[260px]">
          <Progress value={progress} />
        </div>
      )}
      {error ? (
        <p className="mt-2 text-[12px] text-red-700">{error}</p>
      ) : (
        hint && <p className="mt-2 text-[12px] text-mute">{hint}</p>
      )}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
    </div>
  );
}

/** A PDF (the CV). */
export function PdfField({
  label,
  value,
  onChange,
}: {
  label: string;
  value: { url: string; publicId?: string } | null;
  onChange: (v: { url: string; publicId?: string } | null) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");

  async function onFile(file?: File) {
    if (!file) return;
    setError("");
    setProgress(0);
    try {
      const res = await uploadFile(file, "raw", setProgress);
      onChange({ url: res.url, publicId: res.publicId });
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setProgress(null);
      if (input.current) input.current.value = "";
    }
  }

  return (
    <div>
      <span className="mb-1.5 block text-[12px] text-mute">{label}</span>
      <div className="flex flex-wrap items-center gap-3">
        {value ? (
          <a href={value.url} target="_blank" rel="noopener noreferrer" className="text-[14px] underline underline-offset-4">
            View current CV <ArrowUpRight size={11} className="inline-block" />
          </a>
        ) : (
          <span className="text-[14px] text-mute">No CV uploaded</span>
        )}
        <Button variant="secondary" onClick={() => input.current?.click()} disabled={progress !== null}>
          {value ? "Replace PDF" : "Upload PDF"}
        </Button>
        {value && (
          <Button variant="danger" onClick={() => onChange(null)}>
            Remove
          </Button>
        )}
      </div>
      {progress !== null && (
        <div className="mt-3 max-w-[260px]">
          <Progress value={progress} />
        </div>
      )}
      {error && <p className="mt-2 text-[12px] text-red-700">{error}</p>}
      <input
        ref={input}
        type="file"
        accept="application/pdf"
        className="hidden"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
    </div>
  );
}
