"use client";

import { useLayoutEffect, useRef, useState } from "react";
import { Img } from "@/components/ui/img";
import { uploadFile } from "@/lib/upload-client";
import { IMAGE_LAYOUTS, LAYOUT_LABELS, type ImageLayout, type ProjectImage } from "@/lib/types";
import { DragHandle, SortableList } from "./sortable";
import { Progress, inputCls } from "./ui";

type Upload = { id: string; name: string; progress: number; error?: string; preview: string };

const SPAN: Record<ImageLayout, string> = {
  full: "col-span-2",
  original: "col-span-2",
  drawing: "col-span-2",
  half: "col-span-1",
  portrait: "col-span-1",
};

const RASTER_TYPES = ["image/jpeg", "image/png", "image/webp", "image/avif"];

const altFromName =(name: string) =>
  name
    .replace(/\.[^.]+$/, "")
    .replace(/[-_]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);

export function ImageManager({
  value,
  onChange,
  coverKey,
  onCoverChange,
  error,
}: {
  value: ProjectImage[];
  onChange: (images: ProjectImage[]) => void;
  coverKey: string;
  onCoverChange: (key: string) => void;
  error?: string;
}) {
  const [uploads, setUploads] = useState<Upload[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const addInput = useRef<HTMLInputElement>(null);
  const replaceInput = useRef<HTMLInputElement>(null);
  const replaceKey = useRef<string | null>(null);

  // Uploads finish asynchronously; always build on the latest list.
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  }, [value]);
  const commit = (next: ProjectImage[]) => {
    latest.current = next;
    onChange(next);
  };

  const patch = (id: string, p: Partial<Upload>) =>
    setUploads((u) => u.map((x) => (x.id === id ? { ...x, ...p } : x)));

  async function addFiles(files: FileList | File[]) {
    // Raster formats only: SVG and other vector files are never accepted as uploads.
    const list = Array.from(files).filter((f) => RASTER_TYPES.includes(f.type));
    const queue = list.map((file) => ({
      file,
      job: { id: crypto.randomUUID(), name: file.name, progress: 0, preview: URL.createObjectURL(file) },
    }));
    setUploads((u) => [...u, ...queue.map((q) => q.job)]);

    // Upload three at a time, keeping the selected order.
    const results: (ProjectImage | null)[] = new Array(queue.length).fill(null);
    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length) {
        const i = cursor++;
        const { file, job } = queue[i];
        try {
          const res = await uploadFile(file, "image", (p) => patch(job.id, { progress: p }));
          results[i] = {
            ...res,
            key: crypto.randomUUID(),
            alt: altFromName(file.name),
            label: "",
            layout: res.height > res.width * 1.1 ? "portrait" : "full",
          };
          URL.revokeObjectURL(job.preview);
          setUploads((u) => u.filter((x) => x.id !== job.id));
        } catch (e) {
          patch(job.id, { error: e instanceof Error ? e.message : "Upload failed" });
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    const added = results.filter(Boolean) as ProjectImage[];
    if (added.length) {
      const next = [...latest.current, ...added];
      commit(next);
      if (!coverKey || !next.some((i) => i.key === coverKey)) onCoverChange(next[0].key);
    }
  }

  async function replace(file?: File) {
    const key = replaceKey.current;
    replaceKey.current = null;
    if (replaceInput.current) replaceInput.current.value = "";
    if (!file || !key) return;
    const job = { id: crypto.randomUUID(), name: `Replacing — ${file.name}`, progress: 0, preview: URL.createObjectURL(file) };
    setUploads((u) => [...u, job]);
    try {
      const res = await uploadFile(file, "image", (p) => patch(job.id, { progress: p }));
      commit(latest.current.map((img) => (img.key === key ? { ...img, ...res } : img)));
      setUploads((u) => u.filter((x) => x.id !== job.id));
      URL.revokeObjectURL(job.preview);
    } catch (e) {
      patch(job.id, { error: e instanceof Error ? e.message : "Upload failed" });
    }
  }

  const update = (key: string, p: Partial<ProjectImage>) =>
    commit(value.map((img) => (img.key === key ? { ...img, ...p } : img)));

  const move = (index: number, dir: -1 | 1) => {
    const to = index + dir;
    if (to < 0 || to >= value.length) return;
    const next = [...value];
    [next[index], next[to]] = [next[to], next[index]];
    commit(next);
  };

  const remove = (key: string) => {
    const next = value.filter((i) => i.key !== key);
    commit(next);
    if (key === coverKey) onCoverChange(next[0]?.key ?? "");
  };

  return (
    <div>
      <div
        role="button"
        tabIndex={0}
        onClick={() => addInput.current?.click()}
        onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && addInput.current?.click()}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          if (e.dataTransfer.files.length) addFiles(e.dataTransfer.files);
        }}
        className={`flex cursor-pointer flex-col items-center justify-center border border-dashed px-6 py-10 text-center transition-colors ${
          dragOver ? "border-ink bg-soft" : "border-line hover:border-ink"
        } ${error ? "border-red-700" : ""}`}
      >
        <span className="text-[14px]">Add images</span>
        <span className="mt-1 text-[12px] text-mute">Drop files here or tap to choose · JPG, PNG, WebP</span>
      </div>
      {error && <p className="mt-2 text-[12px] text-red-700">{error}</p>}
      <input
        ref={addInput}
        type="file"
        multiple
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={(e) => {
          if (e.target.files?.length) addFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <input
        ref={replaceInput}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={(e) => replace(e.target.files?.[0])}
      />

      {uploads.length > 0 && (
        <ul className="mt-4 space-y-3">
          {uploads.map((u) => (
            <li key={u.id} className="flex items-center gap-3">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={u.preview} alt="" className="h-12 w-16 shrink-0 bg-soft object-cover" />
              <div className="min-w-0 flex-1">
                <div className="flex justify-between gap-3 text-[12px]">
                  <span className="truncate">{u.name}</span>
                  <span className={u.error ? "text-red-700" : "text-mute"}>
                    {u.error ?? `${Math.round(u.progress * 100)}%`}
                  </span>
                </div>
                <div className="mt-1.5">
                  <Progress value={u.error ? 0 : u.progress} />
                </div>
              </div>
              {u.error && (
                <button
                  type="button"
                  className="text-[12px] text-mute hover:text-ink"
                  onClick={() => setUploads((x) => x.filter((y) => y.id !== u.id))}
                >
                  Dismiss
                </button>
              )}
            </li>
          ))}
        </ul>
      )}

      {value.length > 0 && (
        <>
          <p className="mt-6 text-[12px] leading-relaxed text-mute">
            Drag to arrange. The cover opens the project page and appears in galleries; the other images follow in this
            order. Consecutive “Side by side” images are shown as a pair. A section label (for
            example “Spatial Planning”) starts a numbered chapter on the project page. Upload floor plans as PNG or JPG
            and choose “Drawing / floor plan” so they are never cropped.
          </p>
          <SortableList
            items={value}
            getId={(i) => i.key}
            onReorder={commit}
            layout="grid"
            className="mt-4 grid grid-cols-2 items-start gap-3 md:grid-cols-4 md:gap-4"
            itemClassName={(i) => `${SPAN[i.layout]} border border-line bg-paper`}
          >
            {(img, index, handle) => (
              <div>
                <div className="relative aspect-[4/3] overflow-hidden bg-soft">
                  <Img
                    src={img.url}
                    alt={img.alt}
                    fill
                    sizes="(min-width: 768px) 25vw, 50vw"
                    className={img.layout === "drawing" ? "object-contain p-2" : "object-cover"}
                  />
                  <div className="absolute left-1 top-1 bg-paper/90">
                    <DragHandle handle={handle} />
                  </div>
                  {img.key === coverKey && (
                    <span className="absolute right-1 top-1 bg-ink px-2 py-1 text-[11px] text-paper">Cover</span>
                  )}
                </div>
                <div className="space-y-2 p-2.5">
                  <select
                    aria-label="Layout"
                    value={img.layout}
                    onChange={(e) => update(img.key, { layout: e.target.value as ImageLayout })}
                    className={`${inputCls} py-1.5 text-[13px]`}
                  >
                    {IMAGE_LAYOUTS.map((l) => (
                      <option key={l} value={l}>
                        {LAYOUT_LABELS[l]}
                      </option>
                    ))}
                  </select>
                  <input
                    aria-label="Image description"
                    placeholder="Description (alt text)"
                    value={img.alt}
                    maxLength={200}
                    onChange={(e) => update(img.key, { alt: e.target.value })}
                    className={`${inputCls} py-1.5 text-[13px]`}
                  />
                  <input
                    aria-label="Section label"
                    placeholder="Section label, e.g. Spatial Planning"
                    value={img.label ?? ""}
                    maxLength={60}
                    onChange={(e) => update(img.key, { label: e.target.value })}
                    className={`${inputCls} py-1.5 text-[13px]`}
                  />
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px]">
                    {img.key !== coverKey && (
                      <button type="button" className="hover:underline" onClick={() => onCoverChange(img.key)}>
                        Set cover
                      </button>
                    )}
                    <button
                      type="button"
                      className="hover:underline"
                      onClick={() => {
                        replaceKey.current = img.key;
                        replaceInput.current?.click();
                      }}
                    >
                      Replace
                    </button>
                    <button type="button" className="text-red-700 hover:underline" onClick={() => remove(img.key)}>
                      Remove
                    </button>
                    <span className="ml-auto flex gap-1">
                      <button
                        type="button"
                        aria-label="Move earlier"
                        disabled={index === 0}
                        className="px-1 text-mute hover:text-ink disabled:opacity-30"
                        onClick={() => move(index, -1)}
                      >
                        ←
                      </button>
                      <button
                        type="button"
                        aria-label="Move later"
                        disabled={index === value.length - 1}
                        className="px-1 text-mute hover:text-ink disabled:opacity-30"
                        onClick={() => move(index, 1)}
                      >
                        →
                      </button>
                    </span>
                  </div>
                </div>
              </div>
            )}
          </SortableList>
        </>
      )}
    </div>
  );
}
