"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Img } from "@/components/ui/img";
import { FilmPlayer } from "@/components/site/film-player";
import { deleteVideo, refreshVideo, reorderVideos, setVideoHomepage, setVideoStatus } from "@/actions/videos";
import { VIDEO_CATEGORY_LABELS, type Film, type Video } from "@/lib/types";
import { formatBytes, formatDuration, posterOf, toFilm } from "@/lib/video";
import { DragHandle, SortableList } from "./sortable";
import { Notice, inputCls } from "./ui";

const POLL_MS = 8000;
const POLL_FOR_MS = 30 * 60 * 1000;

export const isProcessing = (v: Video) => v.source?.processing === "processing" || v.pending?.processing === "processing";

/** The processing state in words, for the list and the editor. */
export function processingLabel(v: Video) {
  if (!v.source) return { text: "No video", tone: "mute" as const };
  if (v.pending?.processing === "processing") return { text: "Replacement processing…", tone: "mute" as const };
  if (v.pending?.processing === "failed") return { text: "Replacement failed", tone: "error" as const };
  if (v.source.processing === "processing") return { text: "Processing…", tone: "mute" as const };
  if (v.source.processing === "failed") return { text: "Failed", tone: "error" as const };
  return { text: "Ready", tone: "ink" as const };
}

export function VideosList({ videos }: { videos: Video[] }) {
  const router = useRouter();
  const [items, setItems] = useState(videos);
  const [query, setQuery] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [preview, setPreview] = useState<{ film: Film; trigger: HTMLElement } | null>(null);
  const [pending, start] = useTransition();

  const [source, setSource] = useState(videos);
  if (source !== videos) {
    setSource(videos);
    setItems(videos);
  }

  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done?: string) =>
    start(async () => {
      setError("");
      setSaved("");
      const res = await fn();
      if (!res.ok) setError(res.error ?? "Something went wrong.");
      else if (done) setSaved(done);
      router.refresh();
    });

  // While anything is processing, check on it every few seconds (for up to half an hour).
  const processingIds = items.filter(isProcessing).map((v) => v.id).join(",");
  const since = useRef(0);
  useEffect(() => {
    if (!processingIds) return;
    since.current = Date.now();
    const timer = window.setInterval(async () => {
      if (Date.now() - since.current > POLL_FOR_MS) return window.clearInterval(timer);
      for (const id of processingIds.split(",").slice(0, 4)) {
        const res = await refreshVideo(id);
        if (res.ok) setItems((list) => list.map((v) => (v.id === id ? res.data : v)));
      }
    }, POLL_MS);
    return () => window.clearInterval(timer);
  }, [processingIds]);

  const q = query.trim().toLowerCase();
  const shown = useMemo(
    () =>
      q
        ? items.filter((v) => [v.title, VIDEO_CATEGORY_LABELS[v.category], v.location, v.year].join(" ").toLowerCase().includes(q))
        : items,
    [items, q],
  );

  if (items.length === 0) {
    return (
      <div className="border border-dashed border-line px-6 py-16 text-center">
        <p className="text-[14px]">No videos yet.</p>
        <p className="mx-auto mt-1 max-w-[46ch] text-[12px] text-mute">
          The homepage shows “Spaces in Motion” only once a video is published, so nothing changes on the website until then.
        </p>
        <Link href="/admin/videos/new" className="mt-3 inline-block text-[13px] underline underline-offset-4">
          Add your first video
        </Link>
      </div>
    );
  }

  const row = (v: Video, handle?: Record<string, unknown>) => {
    const poster = posterOf(v, v.source);
    const proc = processingLabel(v);
    const film = toFilm(v, null, { preview: true });
    const actions = {
      video: v,
      canPreview: !!film,
      onPreview: (el: HTMLElement) => film && setPreview({ film, trigger: el }),
      onStatus: () => run(() => setVideoStatus(v.id, v.status === "published" ? "draft" : "published"), v.status === "published" ? "Unpublished." : "Published."),
      onHomepage: () => {
        setItems((list) => list.map((x) => (x.id === v.id ? { ...x, showOnHomepage: !x.showOnHomepage } : x)));
        run(() => setVideoHomepage(v.id, !v.showOnHomepage));
      },
      onDelete: () => {
        if (
          window.confirm(
            `Delete “${v.title}”?\n\nThe video, its poster and captions are removed from the website and from Cloudinary. This cannot be undone.`,
          )
        ) {
          setItems((x) => x.filter((y) => y.id !== v.id));
          run(() => deleteVideo(v.id), "Deleted.");
        }
      },
    };
    return (
      <div className="flex items-center gap-3 py-3 md:gap-4" data-video-row={v.id}>
        {handle ? <DragHandle handle={handle} /> : <span className="w-7 shrink-0" />}
        <Link href={`/admin/videos/${v.id}/edit`} className="relative h-14 w-24 shrink-0 overflow-hidden bg-ink md:h-[60px] md:w-[106px]">
          {poster && <Img src={poster} alt="" fill sizes="106px" veil="dark" className="object-cover" />}
        </Link>
        <div className="min-w-0 flex-1">
          <Link href={`/admin/videos/${v.id}/edit`} className="block truncate text-[14px] hover:underline">
            {v.title}
          </Link>
          <p className="truncate text-[12px] text-mute">
            {[VIDEO_CATEGORY_LABELS[v.category], v.location, v.year].filter(Boolean).join(" · ")}
          </p>
          <p className="mt-1 flex flex-wrap gap-x-3 gap-y-0.5 text-[12px] lg:hidden">
            <span className="tabular-nums text-mute">
              {formatDuration(v.source?.duration ?? 0)} · {formatBytes(v.source?.bytes ?? 0)}
            </span>
            <span className={v.status === "published" ? "" : "text-mute"}>{v.status === "published" ? "Published" : "Draft"}</span>
            <span className={proc.tone === "error" ? "text-red-700" : proc.tone === "mute" ? "text-mute" : ""}>{proc.text}</span>
            {v.showOnHomepage && <span>Homepage</span>}
          </p>
        </div>
        <div className="hidden w-14 text-right text-[12px] tabular-nums text-mute lg:block">{formatDuration(v.source?.duration ?? 0)}</div>
        <div className="hidden w-16 text-right text-[12px] tabular-nums text-mute lg:block">{formatBytes(v.source?.bytes ?? 0)}</div>
        <div className="hidden w-20 text-[12px] lg:block">
          <span className={v.status === "published" ? "" : "text-mute"}>{v.status === "published" ? "Published" : "Draft"}</span>
        </div>
        <div className="hidden w-32 text-[12px] lg:block" aria-live="polite">
          <span className={proc.tone === "error" ? "text-red-700" : proc.tone === "mute" ? "text-mute" : ""}>{proc.text}</span>
        </div>
        <details className="relative lg:hidden">
          <summary className="flex h-11 w-11 cursor-pointer list-none items-center justify-center text-[13px]" aria-label={`Actions for ${v.title}`}>
            •••
          </summary>
          <VideoActions {...actions} />
        </details>
        <div className="hidden lg:block">
          <VideoActions {...actions} inline />
        </div>
      </div>
    );
  };

  return (
    <div>
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Search videos"
          aria-label="Search videos"
          className={`${inputCls} sm:max-w-xs`}
        />
        <span className="text-[12px] text-mute" aria-live="polite">
          {pending ? "Saving…" : saved || (q ? `${shown.length} of ${items.length}` : "Drag to change the order on the homepage.")}
        </span>
      </div>
      {error && (
        <div className="mb-4">
          <Notice tone="error">{error}</Notice>
        </div>
      )}
      {q ? (
        <ul className="divide-y divide-line border-y border-line">
          {shown.map((v) => (
            <li key={v.id} className="bg-paper">
              {row(v)}
            </li>
          ))}
          {shown.length === 0 && <li className="py-8 text-center text-[13px] text-mute">No videos match “{query}”.</li>}
        </ul>
      ) : (
        <SortableList
          items={items}
          getId={(v) => v.id}
          onReorder={(next) => {
            setItems(next);
            run(() => reorderVideos(next.map((v) => v.id)), "Order saved.");
          }}
          className="divide-y divide-line border-y border-line"
          itemClassName={() => "bg-paper"}
        >
          {(v, _i, handle) => row(v, handle)}
        </SortableList>
      )}

      {preview &&
        createPortal(<FilmPlayer film={preview.film} returnFocus={preview.trigger} onClose={() => setPreview(null)} />, document.body)}
    </div>
  );
}

function VideoActions({
  video: v,
  inline = false,
  canPreview,
  onPreview,
  onStatus,
  onHomepage,
  onDelete,
}: {
  video: Video;
  inline?: boolean;
  canPreview: boolean;
  onPreview: (el: HTMLElement) => void;
  onStatus: () => void;
  onHomepage: () => void;
  onDelete: () => void;
}) {
  const item = inline ? "hover:underline" : "py-1.5 text-left hover:underline";
  return (
    <div
      className={
        inline
          ? "flex items-center gap-4 text-[12px]"
          : "absolute right-0 z-20 mt-1 flex w-48 flex-col gap-1 border border-line bg-paper p-3 text-[13px] shadow-sm"
      }
    >
      <button type="button" className={`${item} text-left`} title="Show in “Spaces in Motion” on the homepage" aria-pressed={v.showOnHomepage} onClick={onHomepage}>
        {v.showOnHomepage ? "★ Homepage" : "☆ Homepage"}
      </button>
      <button type="button" className={`${item} text-left disabled:opacity-40`} disabled={!canPreview} onClick={(e) => onPreview(e.currentTarget)}>
        Preview
      </button>
      <button type="button" className={`${item} text-left`} onClick={onStatus}>
        {v.status === "published" ? "Unpublish" : "Publish"}
      </button>
      <Link href={`/admin/videos/${v.id}/edit`} className={item}>
        Edit
      </Link>
      <button type="button" className={`${item} text-left text-red-700`} onClick={onDelete}>
        Delete
      </button>
    </div>
  );
}
