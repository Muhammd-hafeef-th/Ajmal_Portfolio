"use client";

import { useEffect, useRef, useState } from "react";
import { discardUpload } from "@/actions/videos";
import { uploadFile } from "@/lib/upload-client";
import type { Captions } from "@/lib/types";
import { Button, Field, Progress, inputCls } from "./ui";

/** SubRip (.srt) to WebVTT: the timestamps use a full stop instead of a comma. */
export function srtToVtt(text: string) {
  return `WEBVTT\n\n${text.replace(/^\uFEFF/, "").replace(/\r/g, "").replace(/(\d\d:\d\d:\d\d),(\d{3})/g, "$1.$2").trim()}\n`;
}

/** An optional captions or subtitles file for the film (WebVTT; SubRip files are converted). */
export function CaptionsField({
  value,
  onChange,
  error,
  onBusy,
}: {
  value: Captions | null;
  onChange: (v: Captions | null) => void;
  error?: string;
  /** Told while the file uploads, so the form waits for it. */
  onBusy?: (busy: boolean) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const busy = progress !== null;
  useEffect(() => onBusy?.(busy), [busy, onBusy]);
  const [problem, setProblem] = useState("");
  const added = useRef<string[]>([]);

  async function onFile(file?: File) {
    if (input.current) input.current.value = "";
    if (!file) return;
    setProblem("");
    try {
      if (file.size > 512 * 1024) throw new Error("Caption files must be under 512 KB.");
      const raw = await file.text();
      const vtt = /\.srt$/i.test(file.name) ? srtToVtt(raw) : raw.replace(/^\uFEFF/, "");
      if (!vtt.startsWith("WEBVTT")) throw new Error("Use a WebVTT (.vtt) or SubRip (.srt) caption file.");
      const name = file.name.replace(/\.(srt|vtt)$/i, "") + ".vtt";
      setProgress(0);
      const res = await uploadFile(new File([vtt], name, { type: "text/vtt" }), "caption", setProgress);
      if (value?.publicId && added.current.includes(value.publicId)) void discardUpload(value.publicId, "caption");
      added.current.push(res.publicId);
      onChange({ url: res.url, publicId: res.publicId || undefined, label: value?.label || "English", lang: value?.lang || "en" });
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Upload failed.");
    } finally {
      setProgress(null);
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-3">
        <span className="text-[14px]">{value ? "Captions added" : <span className="text-mute">No captions</span>}</span>
        <Button variant="secondary" onClick={() => input.current?.click()} disabled={progress !== null}>
          {value ? "Replace file" : "Add captions"}
        </Button>
        {value && (
          <Button variant="danger" onClick={() => onChange(null)}>
            Remove
          </Button>
        )}
      </div>
      {progress !== null && (
        <div className="max-w-[260px]">
          <Progress value={progress} />
        </div>
      )}
      {value && (
        <div className="grid max-w-[420px] gap-4 sm:grid-cols-2">
          <Field label="Name shown in the player">
            <input className={inputCls} value={value.label} maxLength={40} onChange={(e) => onChange({ ...value, label: e.target.value })} />
          </Field>
          <Field label="Language code" hint="For example en or ar">
            <input className={inputCls} value={value.lang} maxLength={12} onChange={(e) => onChange({ ...value, lang: e.target.value })} />
          </Field>
        </div>
      )}
      <p className={`text-[12px] ${problem || error ? "text-red-700" : "text-mute"}`}>
        {problem || error || "Optional. A WebVTT (.vtt) or SubRip (.srt) file; visitors can turn captions on in the player."}
      </p>
      <input ref={input} type="file" accept=".vtt,.srt,text/vtt" className="hidden" onChange={(e) => onFile(e.target.files?.[0])} />
    </div>
  );
}
