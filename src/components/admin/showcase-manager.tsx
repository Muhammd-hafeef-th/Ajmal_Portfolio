"use client";

import { useRouter } from "next/navigation";
import { ArrowUpRight } from "@/components/site/icons";
import { useRef, useState, useTransition, type CSSProperties } from "react";
import { Img } from "@/components/ui/img";
import { saveShowcase } from "@/actions/site";
import { placeYear } from "@/lib/format";
import { uploadFile } from "@/lib/upload-client";
import type { Asset, FocalPoint, HeroItem, ProjectImage } from "@/lib/types";
import { DragHandle, SortableList } from "./sortable";
import { Button, Notice, Progress, Select } from "./ui";

export type HeroProjectOption = {
  id: string;
  title: string;
  location: string;
  year: string;
  published: boolean;
  coverKey: string;
  images: ProjectImage[];
};

const CENTER: FocalPoint = { x: 50, y: 50 };
const pad = (n: number) => String(n).padStart(2, "0");

function newItem(projectId: string): HeroItem {
  return { projectId, imageKey: "", image: null, focal: CENTER, mobileImageKey: "", mobileImage: null, mobileFocal: CENTER };
}

function coverOf(p: HeroProjectOption) {
  return p.images.find((i) => i.key === p.coverKey) ?? p.images[0] ?? null;
}

/** The images an item resolves to, mirroring the public site. */
function resolve(item: HeroItem, p: HeroProjectOption) {
  const byKey = (k: string) => (k ? p.images.find((i) => i.key === k) ?? null : null);
  const desktop: Asset | null = item.image ?? byKey(item.imageKey) ?? coverOf(p);
  const phone: Asset | null = item.mobileImage ?? byKey(item.mobileImageKey) ?? desktop;
  return { desktop, phone };
}

/** A small upload tile used for custom showcase images. */
function UploadTile({ onUploaded, label }: { onUploaded: (a: Asset) => void; label: string }) {
  const input = useRef<HTMLInputElement>(null);
  const [progress, setProgress] = useState<number | null>(null);
  const [error, setError] = useState("");
  return (
    <div className="w-20 shrink-0">
      <button
        type="button"
        onClick={() => input.current?.click()}
        disabled={progress !== null}
        className="grid h-14 w-20 place-items-center border border-dashed border-line text-[11px] leading-tight text-mute hover:border-ink hover:text-ink"
      >
        {progress !== null ? `${Math.round(progress * 100)}%` : label}
      </button>
      {progress !== null && (
        <div className="mt-1">
          <Progress value={progress} />
        </div>
      )}
      {error && <p className="mt-1 text-[11px] text-red-700">{error}</p>}
      <input
        ref={input}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/avif"
        className="hidden"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          if (!file) return;
          setError("");
          setProgress(0);
          try {
            onUploaded(await uploadFile(file, "image", setProgress));
          } catch (err) {
            setError(err instanceof Error ? err.message : "Upload failed.");
          } finally {
            setProgress(null);
            e.target.value = "";
          }
        }}
      />
    </div>
  );
}

function Thumb({
  asset,
  label,
  selected,
  onSelect,
}: {
  asset: Asset | null;
  label: string;
  selected: boolean;
  onSelect: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      title={label}
      className={`relative h-14 w-20 shrink-0 overflow-hidden bg-soft outline-offset-2 ${selected ? "outline outline-1 outline-ink" : "opacity-70 hover:opacity-100"}`}
    >
      {asset ? (
        <Img src={asset.url} alt="" fill sizes="80px" className="object-cover" />
      ) : (
        <span className="text-[11px] text-mute">{label}</span>
      )}
      <span className="absolute inset-x-0 bottom-0 truncate bg-paper/90 px-1 text-left text-[10px] leading-4">{label}</span>
    </button>
  );
}

/**
 * Click (or tap) to set the focal point, previewed in the frame the visitor
 * will actually see: 16:9 on desktop, 4:5 on phones.
 */
function FocalPreview({
  asset,
  focal,
  onChange,
  ratio,
  label,
  caption,
}: {
  asset: Asset | null;
  focal: FocalPoint;
  onChange: (f: FocalPoint) => void;
  ratio: string;
  label: string;
  caption: { title: string; meta: string; counter: string };
}) {
  const set = (e: React.PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    const x = Math.round(Math.min(100, Math.max(0, ((e.clientX - r.left) / r.width) * 100)));
    const y = Math.round(Math.min(100, Math.max(0, ((e.clientY - r.top) / r.height) * 100)));
    onChange({ x, y });
  };
  return (
    <figure className="min-w-0">
      <figcaption className="mb-1.5 flex items-baseline justify-between text-[12px] text-mute">
        <span>{label}</span>
        <span className="tabular-nums">
          {focal.x}% · {focal.y}%
        </span>
      </figcaption>
      <div
        role="slider"
        tabIndex={0}
        aria-label={`${label} focal point`}
        aria-valuetext={`${focal.x}% from left, ${focal.y}% from top`}
        aria-valuenow={focal.x}
        aria-valuemin={0}
        aria-valuemax={100}
        className="relative cursor-crosshair touch-none overflow-hidden bg-soft"
        style={{ aspectRatio: ratio }}
        onPointerDown={(e) => {
          e.currentTarget.setPointerCapture(e.pointerId);
          set(e);
        }}
        onPointerMove={(e) => e.buttons === 1 && set(e)}
        onKeyDown={(e) => {
          const d = e.shiftKey ? 10 : 2;
          const moves: Record<string, [number, number]> = { ArrowLeft: [-d, 0], ArrowRight: [d, 0], ArrowUp: [0, -d], ArrowDown: [0, d] };
          const m = moves[e.key];
          if (!m) return;
          e.preventDefault();
          onChange({ x: Math.min(100, Math.max(0, focal.x + m[0])), y: Math.min(100, Math.max(0, focal.y + m[1])) });
        }}
      >
        {asset && (
          <Img
            src={asset.url}
            alt=""
            fill
            sizes="(min-width: 768px) 360px, 90vw"
            className="pointer-events-none object-cover"
            style={{ objectPosition: `${focal.x}% ${focal.y}%` } as CSSProperties}
            draggable={false}
          />
        )}
        <span
          aria-hidden
          className="pointer-events-none absolute h-5 w-5 -translate-x-1/2 -translate-y-1/2 rounded-full border border-paper shadow-[0_0_0_1px_rgba(17,17,17,0.6)]"
          style={{ left: `${focal.x}%`, top: `${focal.y}%` }}
        />
      </div>
      {/* A miniature of the public caption. */}
      <div className="mt-1.5 flex items-start justify-between gap-3 text-[11px] leading-tight">
        <span className="text-mute tabular-nums">{caption.counter}</span>
        <span className="min-w-0 flex-1">
          <span className="block truncate text-ink">{caption.title}</span>
          <span className="block truncate text-mute">{caption.meta}</span>
        </span>
        <ArrowUpRight size={11} className="inline-block" />
      </div>
    </figure>
  );
}

function ItemEditor({
  item,
  project,
  index,
  total,
  onChange,
}: {
  item: HeroItem;
  project: HeroProjectOption;
  index: number;
  total: number;
  onChange: (patch: Partial<HeroItem>) => void;
}) {
  const { desktop, phone } = resolve(item, project);
  const cover = coverOf(project);
  const caption = {
    title: project.title,
    meta: placeYear(project.location, project.year),
    counter: total > 1 ? `${pad(index + 1)} / ${pad(total)}` : "",
  };
  const label = (img: ProjectImage, i: number) => (img.key === cover?.key ? "Cover" : img.alt || `Image ${i + 1}`);

  return (
    <div className="space-y-6 border-t border-line bg-soft/60 px-3 py-5 md:px-5">
      <div>
        <p className="mb-2 text-[12px] text-mute">Desktop image</p>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pt-1 pb-2">
          {project.images.map((img, i) => (
            <Thumb
              key={img.key}
              asset={img}
              label={label(img, i)}
              selected={!item.image && (item.imageKey ? item.imageKey === img.key : img.key === cover?.key)}
              onSelect={() => onChange({ imageKey: img.key === cover?.key ? "" : img.key, image: null })}
            />
          ))}
          {item.image && <Thumb asset={item.image} label="Custom" selected onSelect={() => {}} />}
          <UploadTile label={item.image ? "Replace upload" : "Upload custom"} onUploaded={(a) => onChange({ image: a })} />
        </div>
        {item.image && (
          <Button variant="ghost" className="text-[12px]" onClick={() => onChange({ image: null })}>
            Use a project image instead
          </Button>
        )}
      </div>

      <div>
        <p className="mb-2 text-[12px] text-mute">Phone image (optional)</p>
        <div className="-mx-1 flex gap-2 overflow-x-auto px-1 pt-1 pb-2">
          <button
            type="button"
            aria-pressed={!item.mobileImage && !item.mobileImageKey}
            onClick={() => onChange({ mobileImageKey: "", mobileImage: null })}
            className={`grid h-14 w-20 shrink-0 place-items-center bg-paper px-1 text-center text-[11px] leading-tight outline-offset-2 ${!item.mobileImage && !item.mobileImageKey ? "outline outline-1 outline-ink" : "text-mute hover:text-ink"}`}
          >
            Same as desktop
          </button>
          {project.images.map((img, i) => (
            <Thumb
              key={img.key}
              asset={img}
              label={label(img, i)}
              selected={!item.mobileImage && item.mobileImageKey === img.key}
              onSelect={() => onChange({ mobileImageKey: img.key, mobileImage: null })}
            />
          ))}
          {item.mobileImage && <Thumb asset={item.mobileImage} label="Custom" selected onSelect={() => {}} />}
          <UploadTile label={item.mobileImage ? "Replace upload" : "Upload custom"} onUploaded={(a) => onChange({ mobileImage: a })} />
        </div>
        <p className="text-[12px] text-mute">A portrait image often works best on phones.</p>
      </div>

      <div>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <p className="text-[12px] text-mute">Focal points — click or drag on each preview to keep the important part in view.</p>
          <Button variant="ghost" className="text-[12px]" onClick={() => onChange({ focal: CENTER, mobileFocal: CENTER })}>
            Reset to centre
          </Button>
        </div>
        <div className="grid gap-6 sm:grid-cols-[minmax(0,1.9fr)_minmax(0,1fr)] sm:items-start">
          <FocalPreview asset={desktop} focal={item.focal} onChange={(focal) => onChange({ focal })} ratio="16 / 9" label="Desktop crop" caption={caption} />
          <div className="max-w-[220px] sm:max-w-none">
            <FocalPreview asset={phone} focal={item.mobileFocal} onChange={(mobileFocal) => onChange({ mobileFocal })} ratio="4 / 5" label="Phone crop" caption={caption} />
          </div>
        </div>
      </div>
    </div>
  );
}

export function ShowcaseManager({ projects, items: initialItems }: { projects: HeroProjectOption[]; items: HeroItem[] }) {
  const router = useRouter();
  const byId = new Map(projects.map((p) => [p.id, p]));
  // Deleted projects are already removed on delete; this guards against stale data.
  const [items, setItems] = useState(() => initialItems.filter((i) => byId.has(i.projectId)));
  const [open, setOpen] = useState<string | null>(null);
  const [dirty, setDirty] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [pending, start] = useTransition();

  const change = (next: HeroItem[]) => {
    setItems(next);
    setDirty(true);
    setMessage(null);
  };
  const patch = (id: string, p: Partial<HeroItem>) => change(items.map((i) => (i.projectId === id ? { ...i, ...p } : i)));

  const available = projects.filter((p) => p.published && p.images.length > 0 && !items.some((i) => i.projectId === p.id));
  const hidden = items.filter((i) => !byId.get(i.projectId)?.published).length;

  const save = () =>
    start(async () => {
      const res = await saveShowcase({ items });
      if (!res.ok) return setMessage({ tone: "error", text: res.error });
      setDirty(false);
      setMessage({ tone: "success", text: "Showcase saved and published." });
      router.refresh();
    });

  return (
    <div className="space-y-5">
      {items.length === 0 ? (
        <p className="text-[13px] text-mute">
          No showcase projects chosen — the homepage shows your selected projects instead (or the first published ones). Add projects below to curate the showcase yourself.
        </p>
      ) : (
        <SortableList
          items={items}
          getId={(i) => i.projectId}
          onReorder={change}
          className="divide-y divide-line border-y border-line"
          itemClassName={() => "bg-paper"}
        >
          {(item, i, handle) => {
            const p = byId.get(item.projectId)!;
            const { desktop } = resolve(item, p);
            const isOpen = open === item.projectId;
            return (
              <div>
                <div className="flex items-center gap-2 py-2 md:gap-3">
                  <DragHandle handle={handle} />
                  <span className="w-5 text-[12px] text-mute tabular-nums">{pad(i + 1)}</span>
                  <div className="relative h-10 w-14 shrink-0 overflow-hidden bg-soft">
                    {desktop && <Img src={desktop.url} alt="" fill sizes="56px" className="object-cover" style={{ objectPosition: `${item.focal.x}% ${item.focal.y}%` }} />}
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-[14px]">{p.title}</p>
                    <p className="truncate text-[12px] text-mute">
                      {!p.published ? "Unpublished — hidden on the website" : i === 0 ? "Shown first" : placeYear(p.location, p.year)}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-1 md:gap-3">
                    {i > 0 && (
                      <Button variant="ghost" className="hidden text-[12px] sm:inline-flex" onClick={() => change([item, ...items.filter((x) => x !== item)])}>
                        Show first
                      </Button>
                    )}
                    <Button variant="ghost" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : item.projectId)}>
                      {isOpen ? "Done" : "Edit"}
                    </Button>
                    <Button variant="danger" onClick={() => change(items.filter((x) => x !== item))}>
                      Remove
                    </Button>
                  </div>
                </div>
                {isOpen && <ItemEditor item={item} project={p} index={i} total={items.length} onChange={(x) => patch(item.projectId, x)} />}
              </div>
            );
          }}
        </SortableList>
      )}

      {hidden > 0 && (
        <Notice>
          {hidden === 1 ? "One project is" : `${hidden} projects are`} unpublished, so the website skips {hidden === 1 ? "it" : "them"} until published again.
        </Notice>
      )}

      {available.length > 0 && (
        <Select
          aria-label="Add a published project to the showcase"
          value=""
          onChange={(e) => {
            const id = e.target.value;
            if (!id) return;
            change([...items, newItem(id)]);
            setOpen(id);
          }}
        >
          <option value="">Add a published project…</option>
          {available.map((p) => (
            <option key={p.id} value={p.id}>
              {p.title}
            </option>
          ))}
        </Select>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <Button onClick={save} disabled={pending || !dirty}>
          {pending ? "Saving…" : "Save showcase"}
        </Button>
        <a href="/" target="_blank" rel="noopener noreferrer" className="text-[13px] underline-offset-4 hover:underline">
          View homepage <ArrowUpRight size={11} className="inline-block" />
        </a>
        <span className="text-[13px]" role="status" aria-live="polite">
          {message ? (
            <span className={message.tone === "error" ? "text-red-700" : "text-ink"}>{message.text}</span>
          ) : dirty ? (
            <span className="text-mute">Unsaved changes</span>
          ) : null}
        </span>
      </div>
    </div>
  );
}
