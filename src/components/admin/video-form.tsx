"use client";

import { useAdminRouter as useRouter } from "./nav-progress";
import { useCallback, useEffect, useRef, useState, useTransition } from "react";
import { createPortal } from "react-dom";
import { Controller, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FilmPlayer } from "@/components/site/film-player";
import { deleteVideo, refreshVideo, saveVideo } from "@/actions/videos";
import { uploadFile } from "@/lib/upload-client";
import { VIDEO_CATEGORIES, VIDEO_CATEGORY_LABELS, type Film, type Video } from "@/lib/types";
import { videoSchema, type VideoInput } from "@/lib/validation";
import { autoPosterTime, toFilm } from "@/lib/video";
import { CaptionsField } from "./captions-field";
import { PosterPicker, captureFrame } from "./poster-picker";
import { Button, Field, Input, Panel, SaveBar, Select, Textarea, inputCls } from "./ui";
import { VideoUploader, type NewUpload } from "./video-uploader";
import { isProcessing, processingLabel } from "./videos-list";

type ProjectOption = { id: string; title: string; published: boolean };

export function VideoForm({
  video,
  projects,
  count,
  position,
  cloudinary,
}: {
  video: Video | null;
  projects: ProjectOption[];
  count: number;
  position?: number;
  cloudinary: boolean;
}) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const [message, setMessage] = useState<{ tone: "error" | "success"; text: string } | null>(null);
  const [uploading, setUploading] = useState(false);
  const [posterUploading, setPosterBusy] = useState(false);
  const [capturedFor, setCapturedFor] = useState<string | null>(null);
  const [captionsBusy, setCaptionsBusy] = useState(false);
  const [upload, setUpload] = useState<NewUpload | null>(null);
  const [live, setLive] = useState(video);
  const [preview, setPreview] = useState<{ film: Film; trigger: HTMLElement } | null>(null);
  const [positionText, setPositionText] = useState(String(position ?? count + 1));
  const submitting = useRef(false);

  const form = useForm<VideoInput>({
    resolver: zodResolver(videoSchema),
    defaultValues: {
      title: video?.title ?? "",
      description: video?.description ?? "",
      location: video?.location ?? "",
      year: video?.year ?? "",
      category: video?.category ?? "interior-walkthrough",
      projectId: video?.projectId ?? "",
      upload: null,
      poster: video?.poster ?? null,
      posterTime: video?.posterTime ?? null,
      posterFocal: video?.posterFocal ?? { x: 50, y: 50 },
      captions: video?.captions ?? null,
      status: video?.status ?? "draft",
      showOnHomepage: video?.showOnHomepage ?? true,
      position: null,
    },
  });
  const { register, control, handleSubmit, formState, setValue, setError, getValues } = form;
  const errors = formState.errors;
  const status = useWatch({ control, name: "status" });
  const poster = useWatch({ control, name: "poster" });
  const posterTime = useWatch({ control, name: "posterTime" });
  const posterFocal = useWatch({ control, name: "posterFocal" });
  // Saving waits for a poster or captions upload, and in development for the automatic frame being captured.
  const posterBusy = posterUploading || captionsBusy || (!!upload && upload.source.provider === "local" && !poster && capturedFor !== upload.previewUrl);

  const source = upload?.source ?? live?.pending ?? live?.source ?? null;
  const frameUrl = upload?.previewUrl ?? (source?.provider === "local" ? source.url : null);
  const dirty = formState.isDirty || !!upload;

  // A saved film still processing: check on it while the editor is open.
  useEffect(() => {
    if (!live || !isProcessing(live)) return;
    const timer = window.setInterval(async () => {
      const res = await refreshVideo(live.id);
      if (res.ok) setLive(res.data);
    }, 8000);
    return () => window.clearInterval(timer);
  }, [live]);

  // Development uploads (no Cloudinary): capture the automatic poster frame in the browser.
  useEffect(() => {
    if (!upload || upload.source.provider !== "local" || getValues("poster")) return;
    let cancelled = false;
    const t = autoPosterTime(upload.source.duration);
    captureFrame(upload.previewUrl, t)
      .then((file) => uploadFile(file, "poster"))
      .then((res) => {
        if (cancelled) return;
        setValue("poster", res, { shouldDirty: true });
        setValue("posterTime", t, { shouldDirty: true });
      })
      .catch(() => {})
      .finally(() => !cancelled && setCapturedFor(upload.previewUrl));
    return () => {
      cancelled = true;
    };
  }, [upload, getValues, setValue]);

  // Warn before leaving with an upload running or changes not saved.
  useEffect(() => {
    if (!dirty && !uploading) return;
    const onUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest("a[href]") as HTMLAnchorElement | null;
      if (!a || a.target === "_blank" || e.defaultPrevented || e.metaKey || e.ctrlKey) return;
      const text = uploading ? "A video is still uploading. Leave and cancel the upload?" : "You have unsaved changes. Leave without saving?";
      if (!window.confirm(text)) {
        e.preventDefault();
        e.stopPropagation();
      }
    };
    window.addEventListener("beforeunload", onUnload);
    document.addEventListener("click", onClick, true);
    return () => {
      window.removeEventListener("beforeunload", onUnload);
      document.removeEventListener("click", onClick, true);
    };
  }, [dirty, uploading]);

  const onUploaded = useCallback(
    (next: NewUpload | null) => {
      setUpload(next);
      if (next) {
        // A frame of the previous video does not fit the new one.
        if (cloudinary && getValues("posterTime") !== null && !getValues("poster")) setValue("posterTime", null, { shouldDirty: true });
        if (!getValues("title")) {
          const title = next.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ").replace(/\s+/g, " ").trim().slice(0, 140);
          if (title) setValue("title", title, { shouldDirty: true });
        }
      }
    },
    [cloudinary, getValues, setValue],
  );

  const submit = (nextStatus: "draft" | "published") =>
    handleSubmit(
      (values) => {
        if (submitting.current || uploading || posterBusy) return;
        const wanted = Number.parseInt(positionText, 10);
        const pos = Number.isFinite(wanted) && wanted >= 1 && wanted !== (position ?? count + 1) ? wanted : null;
        submitting.current = true;
        setMessage(null);
        start(async () => {
          const res = await saveVideo(video?.id ?? null, { ...values, status: nextStatus, upload: upload?.claim ?? null, position: pos });
          submitting.current = false;
          if (!res.ok) {
            for (const [k, v] of Object.entries(res.fieldErrors ?? {})) setError(k as keyof VideoInput, { message: v });
            setMessage({ tone: "error", text: res.error });
            return;
          }
          const saved = res.data.video;
          form.reset({ ...values, status: nextStatus, upload: null, position: null });
          setUpload(null);
          setLive(saved);
          if (!video) return router.replace(`/admin/videos/${res.data.id}/edit?created=1`);
          const text = saved.pending
            ? "Saved. The new video is processing; the current one stays online until it is ready."
            : saved.source?.processing === "processing"
              ? nextStatus === "published"
                ? "Published. It appears on the homepage as soon as processing finishes."
                : "Saved as draft. The video is still processing."
              : nextStatus === "published"
                ? "Published."
                : "Saved as draft.";
          setMessage({ tone: "success", text });
          router.refresh();
        });
      },
      () => setMessage({ tone: "error", text: "Please check the highlighted fields." }),
    );

  const onDelete = () => {
    if (!video) return;
    if (!window.confirm(`Delete “${video.title}”?\n\nThe video, its poster and captions are removed from the website and from Cloudinary. This cannot be undone.`)) return;
    start(async () => {
      const res = await deleteVideo(video.id);
      if (!res.ok) return setMessage({ tone: "error", text: res.error });
      form.reset(getValues());
      router.replace("/admin/videos");
      router.refresh();
    });
  };

  const openPreview = (trigger: HTMLElement) => {
    const v = getValues();
    const film = toFilm(
      {
        id: video?.id ?? "preview",
        title: v.title || "Untitled film",
        description: v.description,
        location: v.location,
        year: v.year,
        category: v.category,
        projectId: null,
        source,
        pending: null,
        poster: v.poster,
        posterTime: v.posterTime,
        posterFocal: v.posterFocal,
        captions: v.captions,
        status: v.status,
        showOnHomepage: v.showOnHomepage,
        order: 0,
        updatedAt: "",
      },
      null,
      { preview: true, source },
    );
    if (film) setPreview({ film, trigger });
  };

  const proc = live ? processingLabel(live) : null;
  const canSave = !uploading && !posterBusy && !pending;

  return (
    <form onSubmit={(e) => e.preventDefault()} noValidate className="space-y-10">
      <Panel
        title="Video"
        description="Upload the film straight from this computer or phone. You can fill in the details while it uploads."
      >
        <VideoUploader
          key={`${live?.source?.publicId ?? live?.source?.url ?? ""}|${live?.pending?.publicId ?? ""}`}
          current={live?.source ?? null}
          pending={live?.pending ?? null}
          posterUrl={poster?.url ?? null}
          onUploaded={onUploaded}
          onBusy={setUploading}
          error={(errors.upload as { message?: string } | undefined)?.message}
        />
      </Panel>

      <Panel title="Details" description="Shown with the film on the homepage. Only filled fields appear.">
        <Field label="Title" error={errors.title?.message}>
          <Input {...register("title")} aria-invalid={!!errors.title} placeholder="The Meadows Retreat" autoFocus={!video} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label="Category" error={errors.category?.message}>
            <Select {...register("category")}>
              {VIDEO_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {VIDEO_CATEGORY_LABELS[c]}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Related project" hint="Optional. Adds a “View project” link." error={errors.projectId?.message}>
            <Select {...register("projectId")}>
              <option value="">None — a standalone film</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                  {p.published ? "" : " (draft)"}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Location" error={errors.location?.message}>
            <Input {...register("location")} placeholder="Dubai, UAE" />
          </Field>
          <Field label="Year" error={errors.year?.message}>
            <Input {...register("year")} inputMode="numeric" placeholder="2026" />
          </Field>
        </div>
        <Field label="Short description" hint="Optional — one or two sentences." error={errors.description?.message}>
          <Textarea {...register("description")} rows={3} maxLength={600} />
        </Field>
      </Panel>

      <Panel title="Poster" description="The still shown before the film plays. Visitors download only this image until they press play.">
        <PosterPicker
          cloudinary={cloudinary}
          source={source}
          frameUrl={frameUrl}
          value={{ poster: poster ?? null, posterTime: posterTime ?? null, posterFocal: posterFocal ?? { x: 50, y: 50 } }}
          onChange={(p) => {
            if (p.poster !== undefined) setValue("poster", p.poster, { shouldDirty: true });
            if (p.posterTime !== undefined) setValue("posterTime", p.posterTime, { shouldDirty: true });
            if (p.posterFocal) setValue("posterFocal", p.posterFocal, { shouldDirty: true });
          }}
          error={(errors.poster as { message?: string } | undefined)?.message}
          onBusy={setPosterBusy}
        />
      </Panel>

      <Panel title="Captions" description="Optional subtitles or captions.">
        <Controller
          control={control}
          name="captions"
          render={({ field }) => (
            <CaptionsField
              value={field.value}
              onChange={field.onChange}
              error={(errors.captions as { message?: string } | undefined)?.message}
              onBusy={setCaptionsBusy}
            />
          )}
        />
      </Panel>

      <Panel title="Homepage" description="Published films appear in “Spaces in Motion”, in this order.">
        <label className="flex items-start gap-3 text-[14px]">
          <input type="checkbox" {...register("showOnHomepage")} className="mt-1 h-4 w-4 accent-ink" />
          <span>
            Show on the homepage
            <span className="block text-[12px] text-mute">Turn off to keep a published film off the homepage for now.</span>
          </span>
        </label>
        <Field label="Position" hint={`1 is first; there ${count === 1 ? "is 1 film" : `are ${count} films`}. You can also drag films in the Videos list.`}>
          <input
            className={`${inputCls} max-w-[120px]`}
            type="number"
            min={1}
            max={Math.max(1, count + (video ? 0 : 1))}
            value={positionText}
            onChange={(e) => setPositionText(e.target.value)}
            onBlur={() => setValue("position", null, { shouldDirty: true })}
          />
        </Field>
      </Panel>

      {video && (
        <Panel title="Danger zone" description="Deleting removes the film from the website and its files from Cloudinary.">
          <div>
            <Button variant="danger" onClick={onDelete} disabled={pending}>
              Delete video
            </Button>
          </div>
        </Panel>
      )}

      <SaveBar
        message={
          message ? (
            <span className={message.tone === "error" ? "text-red-700" : "text-ink"} role="status">
              {message.text}
            </span>
          ) : uploading ? (
            "Uploading — you can keep editing."
          ) : dirty ? (
            "Unsaved changes"
          ) : video ? (
            `${status === "published" ? "Published" : "Draft — not visible on the website"}${proc && proc.text !== "Ready" ? ` · ${proc.text}` : ""}`
          ) : (
            "New video"
          )
        }
      >
        <button
          type="button"
          onClick={(e) => openPreview(e.currentTarget)}
          disabled={!source}
          className="px-1 py-2 text-[13px] underline-offset-4 hover:underline disabled:opacity-40"
        >
          Preview
        </button>
        {(!video || status === "draft") && (
          <Button variant="secondary" onClick={(e) => submit("draft")(e)} disabled={!canSave}>
            Save draft
          </Button>
        )}
        {video && status === "published" && (
          <Button variant="secondary" onClick={(e) => submit("draft")(e)} disabled={!canSave}>
            Unpublish
          </Button>
        )}
        <Button onClick={(e) => submit("published")(e)} disabled={!canSave}>
          {pending ? "Saving…" : status === "published" && video ? "Update" : "Publish"}
        </Button>
      </SaveBar>

      {preview &&
        createPortal(<FilmPlayer film={preview.film} returnFocus={preview.trigger} onClose={() => setPreview(null)} />, document.body)}
    </form>
  );
}
