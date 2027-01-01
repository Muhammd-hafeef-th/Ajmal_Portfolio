"use server";

import { isValidObjectId } from "mongoose";
import { requireAdmin } from "@/lib/auth-guard";
import { connectDB } from "@/lib/db";
import { CategoryModel, ProjectModel, SettingsModel } from "@/lib/models";
import { categorySchema, projectSchema, slugify, type ProjectInput } from "@/lib/validation";
import { destroyAssets } from "@/lib/cloudinary";
import { type ActionResult, errorMessage, fail, ok, publishContent, zodFail } from "./shared";

/* ── Projects ─────────────────────────────────────────── */

export async function saveProject(
  id: string | null,
  input: ProjectInput,
): Promise<ActionResult<{ id: string; slug: string }>> {
  try {
    await requireAdmin();
    const parsed = projectSchema.safeParse(input);
    if (!parsed.success) return zodFail(parsed.error);
    const data = parsed.data;
    if (id && !isValidObjectId(id)) return fail("Project not found.");
    if (data.status === "published" && data.images.length === 0) {
      return fail("Add at least one image before publishing.", { images: "Add at least one image" });
    }

    await connectDB();
    const clash = await ProjectModel.exists({ slug: data.slug, ...(id ? { _id: { $ne: id } } : {}) });
    if (clash) return fail("That URL is already used by another project.", { slug: "Already in use" });

    const keys = new Set(data.images.map((i) => i.key));
    const doc = {
      ...data,
      category: data.categoryId || null,
      coverKey: keys.has(data.coverKey) ? data.coverKey : (data.images[0]?.key ?? ""),
    };

    if (id) {
      const before = await ProjectModel.findById(id).select("images").lean();
      if (!before) return fail("Project not found.");
      await ProjectModel.updateOne({ _id: id }, doc);
      const kept = new Set(data.images.map((i) => i.publicId).filter(Boolean));
      const removed = before.images.map((i) => i.publicId ?? "").filter((p) => p && !kept.has(p));
      await destroyAssets(removed);
      publishContent();
      return ok({ id, slug: data.slug });
    }

    // New projects appear first.
    const first = await ProjectModel.findOne().sort({ order: 1 }).select("order").lean();
    const created = await ProjectModel.create({ ...doc, order: (first?.order ?? 1) - 1 });
    publishContent();
    return ok({ id: String(created._id), slug: created.slug });
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function deleteProject(id: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!isValidObjectId(id)) return fail("Project not found.");
    await connectDB();
    const doc = await ProjectModel.findByIdAndDelete(id).lean();
    if (!doc) return fail("Project not found.");
    const settings = await SettingsModel.findOne({ key: "main" }).select("heroProjects").lean();
    const heroUploads = (settings?.heroProjects ?? [])
      .filter((h) => String(h.project) === String(doc._id))
      .flatMap((h) => [h.image?.publicId ?? "", h.mobileImage?.publicId ?? ""]);
    await SettingsModel.updateOne(
      { key: "main" },
      { $pull: { featuredProjectIds: doc._id, heroProjects: { project: doc._id } } },
    );
    await destroyAssets([...doc.images.map((i) => i.publicId ?? ""), ...heroUploads]);
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function setProjectStatus(id: string, status: "draft" | "published"): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!isValidObjectId(id)) return fail("Project not found.");
    await connectDB();
    const doc = await ProjectModel.findById(id).select("images").lean();
    if (!doc) return fail("Project not found.");
    if (status === "published" && doc.images.length === 0) return fail("Add images before publishing.");
    await ProjectModel.updateOne({ _id: id }, { status });
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function reorderProjects(ids: string[]): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!Array.isArray(ids) || ids.length > 2000 || !ids.every(isValidObjectId)) return fail("Invalid order.");
    await connectDB();
    await ProjectModel.bulkWrite(
      ids.map((id, order) => ({ updateOne: { filter: { _id: id }, update: { $set: { order } } } })),
    );
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function toggleFeatured(id: string): Promise<ActionResult<{ featured: boolean }>> {
  try {
    await requireAdmin();
    if (!isValidObjectId(id)) return fail("Project not found.");
    await connectDB();
    const settings = await SettingsModel.findOne({ key: "main" }).select("featuredProjectIds").lean();
    const current = (settings?.featuredProjectIds ?? []).map(String);
    const featured = !current.includes(id);
    await SettingsModel.updateOne(
      { key: "main" },
      featured ? { $addToSet: { featuredProjectIds: id } } : { $pull: { featuredProjectIds: id } },
      { upsert: true },
    );
    publishContent();
    return ok({ featured });
  } catch (err) {
    return fail(errorMessage(err));
  }
}

/* ── Categories ───────────────────────────────────────── */

export async function createCategory(name: string): Promise<ActionResult<{ id: string }>> {
  try {
    await requireAdmin();
    const parsed = categorySchema.safeParse({ name });
    if (!parsed.success) return zodFail(parsed.error);
    const slug = slugify(parsed.data.name);
    if (!slug) return fail("Use letters or numbers in the name.");
    await connectDB();
    if (await CategoryModel.exists({ slug })) return fail("That category already exists.");
    const last = await CategoryModel.findOne().sort({ order: -1 }).select("order").lean();
    const created = await CategoryModel.create({ name: parsed.data.name, slug, order: (last?.order ?? -1) + 1 });
    publishContent();
    return ok({ id: String(created._id) });
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function renameCategory(id: string, name: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    const parsed = categorySchema.safeParse({ name });
    if (!parsed.success) return zodFail(parsed.error);
    if (!isValidObjectId(id)) return fail("Category not found.");
    const slug = slugify(parsed.data.name);
    await connectDB();
    if (await CategoryModel.exists({ slug, _id: { $ne: id } })) return fail("That category already exists.");
    await CategoryModel.updateOne({ _id: id }, { name: parsed.data.name, slug });
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function deleteCategory(id: string): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!isValidObjectId(id)) return fail("Category not found.");
    await connectDB();
    await CategoryModel.deleteOne({ _id: id });
    await ProjectModel.updateMany({ category: id }, { $set: { category: null } });
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function reorderCategories(ids: string[]): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!Array.isArray(ids) || ids.length > 200 || !ids.every(isValidObjectId)) return fail("Invalid order.");
    await connectDB();
    await CategoryModel.bulkWrite(
      ids.map((id, order) => ({ updateOne: { filter: { _id: id }, update: { $set: { order } } } })),
    );
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}
