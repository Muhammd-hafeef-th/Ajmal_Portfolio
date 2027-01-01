"use server";

import { isValidObjectId } from "mongoose";
import { requireAdmin } from "@/lib/auth-guard";
import { connectDB } from "@/lib/db";
import { ProjectModel, VideoModel } from "@/lib/models";
import { toVideo } from "@/lib/serialize";
import { destroyAssets, ownsPublicId } from "@/lib/cloudinary";
import { cloudinaryEnabled } from "@/lib/env";
import type { Video, VideoSource } from "@/lib/types";
import { videoSchema, videoUploadSchema, type VideoInput } from "@/lib/validation";
import {
  VideoRejected,
  checkProcessing,
  refreshProcessing,
  sourceForCheck,
  releaseCaptions,
  releaseImages,
  releaseVideos,
  verifyCaptions,
  verifyUpload,
} from "@/lib/video-server";
import { type ActionResult, errorMessage, fail, ok, publishContent, zodFail } from "./shared";

const notFound = () => fail("Film not found.");

async function resequence(id: string, position: number) {
  const docs = await VideoModel.find().sort({ order: 1, _id: 1 }).select("_id").lean();
  const ids = docs.map((d) => String(d._id)).filter((x) => x !== id);
  ids.splice(Math.min(Math.max(position - 1, 0), ids.length), 0, id);
  await VideoModel.bulkWrite(ids.map((x, order) => ({ updateOne: { filter: { _id: x }, update: { $set: { order } } } })));
}

/**
 * Saves a film. A new upload is verified with Cloudinary first. When it
 * replaces a video that is already online, the old one stays live until the
 * new one has finished processing, and is removed only after that.
 */
export async function saveVideo(
  id: string | null,
  input: VideoInput,
): Promise<ActionResult<{ id: string; video: Video }>> {
  try {
    await requireAdmin();
    const parsed = videoSchema.safeParse(input);
    if (!parsed.success) return zodFail(parsed.error);
    const data = parsed.data;
    if (id && !isValidObjectId(id)) return notFound();

    await connectDB();
    const before = id ? await VideoModel.findById(id).lean() : null;
    if (id && !before) return notFound();

    // The same upload sent twice (a double click, a retried request) is not a new upload.
    const known = [before?.source?.publicId, before?.pending?.publicId].filter(Boolean);
    const upload = data.upload && !(data.upload.publicId && known.includes(data.upload.publicId)) ? data.upload : null;
    if (!before && !upload) return fail("Upload a video first.", { upload: "Upload a video" });

    let verified: VideoSource | null = null;
    if (upload) {
      try {
        verified = await verifyUpload(upload);
      } catch (err) {
        if (err instanceof VideoRejected) return fail(err.message, { upload: err.message });
        throw err;
      }
    }

    if (data.poster?.publicId && !ownsPublicId(data.poster.publicId, "poster")) return fail("That poster image cannot be used.", { poster: "Upload the poster again" });
    if (!cloudinaryEnabled && !data.poster) return fail("Add a poster image.", { poster: "Add a poster image" });
    if (data.captions && data.captions.url !== before?.captions?.url) {
      if (data.captions.publicId && !ownsPublicId(data.captions.publicId, "caption")) return fail("That caption file cannot be used.");
      try {
        await verifyCaptions(data.captions.url);
      } catch (err) {
        if (err instanceof VideoRejected) return fail(err.message, { captions: err.message });
        throw err;
      }
    }

    const project = data.projectId && (await ProjectModel.exists({ _id: data.projectId })) ? data.projectId : null;
    const doc: Record<string, unknown> = {
      title: data.title,
      description: data.description,
      location: data.location,
      year: data.year,
      category: data.category,
      project,
      poster: data.poster,
      posterTime: data.posterTime,
      posterFocal: data.posterFocal,
      captions: data.captions,
      status: data.status,
      showOnHomepage: data.showOnHomepage,
    };

    const releaseLater: string[] = [];
    if (verified) {
      const stamped = { ...verified, checkedAt: new Date() };
      if (!before?.source || verified.processing === "ready") {
        doc.source = stamped;
        doc.pending = null;
        if (before?.source?.publicId) releaseLater.push(before.source.publicId);
      } else {
        doc.pending = stamped; // the live video stays online meanwhile
      }
      if (before?.pending?.publicId) releaseLater.push(before.pending.publicId);
    }

    const duration = (verified && doc.source ? verified.duration : before?.source?.duration) ?? 0;
    if (typeof data.posterTime === "number" && duration && data.posterTime > duration) doc.posterTime = null;

    let savedId = id;
    if (before) {
      await VideoModel.updateOne({ _id: before._id }, { $set: doc });
    } else {
      const last = await VideoModel.findOne().sort({ order: -1 }).select("order").lean();
      const created = await VideoModel.create({ ...doc, order: (last?.order ?? -1) + 1 });
      savedId = String(created._id);
    }
    if (data.position !== null) await resequence(savedId!, data.position);

    // Only now, with the new state saved, remove what nothing uses any more.
    if (before) {
      await releaseVideos(releaseLater, before._id);
      if (before.poster?.publicId && before.poster.publicId !== data.poster?.publicId) await releaseImages([before.poster.publicId], before._id);
      if (before.captions?.publicId && before.captions.publicId !== data.captions?.publicId) await releaseCaptions([before.captions.publicId], before._id);
    }

    publishContent();
    const fresh = await VideoModel.findById(savedId).lean();
    return ok({ id: savedId!, video: toVideo(fresh) });
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function deleteVideo(id: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!isValidObjectId(id)) return notFound();
    await connectDB();
    const doc = await VideoModel.findByIdAndDelete(id).lean();
    if (!doc) return notFound();
    // The site no longer refers to these files; remove them unless another film uses them.
    await Promise.allSettled([
      releaseVideos([doc.source?.publicId ?? "", doc.pending?.publicId ?? ""], doc._id),
      releaseImages([doc.poster?.publicId ?? ""], doc._id),
      releaseCaptions([doc.captions?.publicId ?? ""], doc._id),
    ]);
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function setVideoStatus(id: string, status: "draft" | "published"): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!isValidObjectId(id)) return notFound();
    await connectDB();
    const doc = await VideoModel.findById(id).select("source").lean();
    if (!doc) return notFound();
    if (status === "published" && !doc.source) return fail("Upload a video before publishing.");
    await VideoModel.updateOne({ _id: id }, { $set: { status } });
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function setVideoHomepage(id: string, showOnHomepage: boolean): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!isValidObjectId(id)) return notFound();
    await connectDB();
    const res = await VideoModel.updateOne({ _id: id }, { $set: { showOnHomepage } });
    if (!res.matchedCount) return notFound();
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function reorderVideos(ids: string[]): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!Array.isArray(ids) || ids.length > 1000 || !ids.every(isValidObjectId)) return fail("Invalid order.");
    await connectDB();
    await VideoModel.bulkWrite(ids.map((id, order) => ({ updateOne: { filter: { _id: id }, update: { $set: { order } } } })));
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

/** Checks a processing film again (called by the admin while it waits). */
export async function refreshVideo(id: string): Promise<ActionResult<Video>> {
  try {
    await requireAdmin();
    if (!isValidObjectId(id)) return notFound();
    await connectDB();
    const doc = await VideoModel.findById(id).lean();
    if (!doc) return notFound();
    if (await refreshProcessing(doc)) publishContent();
    return ok(toVideo(await VideoModel.findById(id).lean()));
  } catch (err) {
    return fail(errorMessage(err));
  }
}

/** Removes an upload that was cancelled or replaced before it was ever saved to a film. */
export async function discardUpload(publicId: string, kind: "video" | "poster" | "caption"): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!ownsPublicId(publicId, kind)) return ok(undefined);
    await connectDB();
    const field = kind === "video" ? ["source.publicId", "pending.publicId"] : kind === "poster" ? ["poster.publicId"] : ["captions.publicId"];
    const used = await VideoModel.exists({ $or: field.map((f) => ({ [f]: publicId })) });
    if (!used) await destroyAssets([publicId], kind === "video" ? "video" : kind === "poster" ? "image" : "raw");
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

type Stage = "processing" | "thumbnail" | "ready" | "failed";

/**
 * Right after an upload finishes: confirms it with Cloudinary (the trusted
 * size, length and dimensions) before it is saved to a film.
 */
export async function inspectUpload(claim: unknown): Promise<ActionResult<{ source: VideoSource; stage: Stage }>> {
  try {
    await requireAdmin();
    const parsed = videoUploadSchema.safeParse(claim);
    if (!parsed.success) return fail("Invalid upload.");
    const source = await verifyUpload(parsed.data);
    const stage: Stage = source.processing === "ready" ? "ready" : source.processing === "failed" ? "failed" : "processing";
    return ok({ source, stage });
  } catch (err) {
    if (err instanceof VideoRejected) return fail(err.message);
    return fail(errorMessage(err));
  }
}

/** While the admin waits: has Cloudinary finished preparing this upload? */
export async function uploadStage(
  publicId: string,
  version: number,
  duration: number,
): Promise<ActionResult<{ stage: Stage; hls: boolean; error: string }>> {
  try {
    await requireAdmin();
    const source = sourceForCheck(String(publicId), Number(version) || 0, Number(duration) || 0);
    if (!source) return ok({ stage: "ready", hls: false, error: "" });
    const r = await checkProcessing(source);
    return ok({ stage: r.stage, hls: r.hls, error: r.error });
  } catch (err) {
    return fail(errorMessage(err));
  }
}
