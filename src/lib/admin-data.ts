import "server-only";
import { isValidObjectId } from "mongoose";
import { connectDB } from "./db";
import { CategoryModel, ProfileModel, ProjectModel, SettingsModel, VideoModel } from "./models";
import { toCategory, toProfile, toProject, toSettings, toVideo } from "./serialize";

/** Uncached reads for the admin dashboard (always fresh, drafts included). */

export async function adminCategories() {
  await connectDB();
  return (await CategoryModel.find().sort({ order: 1, name: 1 }).lean()).map(toCategory);
}

export async function adminProjects() {
  await connectDB();
  const cats = await adminCategories();
  const map = new Map(cats.map((c) => [c.id, c]));
  const docs = await ProjectModel.find().sort({ order: 1, _id: 1 }).lean();
  return docs.map((d) => toProject(d, map));
}

export async function adminProject(id: string) {
  if (!isValidObjectId(id)) return null;
  await connectDB();
  const doc = await ProjectModel.findById(id).lean();
  if (!doc) return null;
  const cats = await adminCategories();
  return toProject(doc, new Map(cats.map((c) => [c.id, c])));
}

export async function adminProfile() {
  await connectDB();
  return toProfile(await ProfileModel.findOne({ key: "main" }).lean());
}

export async function adminSettings() {
  await connectDB();
  return toSettings(await SettingsModel.findOne({ key: "main" }).lean());
}

export async function adminVideos() {
  await connectDB();
  return (await VideoModel.find().sort({ order: 1, _id: 1 }).lean()).map(toVideo);
}

export async function adminVideo(id: string) {
  if (!isValidObjectId(id)) return null;
  await connectDB();
  const doc = await VideoModel.findById(id).lean();
  return doc ? toVideo(doc) : null;
}

/** Projects a film can be linked to (titles only). */
export async function adminProjectOptions() {
  await connectDB();
  const docs = await ProjectModel.find().sort({ order: 1, _id: 1 }).select("title status").lean();
  return docs.map((d) => ({ id: String(d._id), title: d.title, published: d.status === "published" }));
}
