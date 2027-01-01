"use server";

import bcrypt from "bcryptjs";
import { isValidObjectId } from "mongoose";
import { requireAdmin } from "@/lib/auth-guard";
import { connectDB } from "@/lib/db";
import { ProfileModel, ProjectModel, SettingsModel, UserModel } from "@/lib/models";
import {
  heroTextSchema,
  type HeroTextInput,
  showcaseSchema,
  type ShowcaseInput,
  passwordSchema,
  profileSchema,
  settingsSchema,
  type ProfileInput,
  type SettingsInput,
} from "@/lib/validation";
import { destroyAssets } from "@/lib/cloudinary";
import { type ActionResult, errorMessage, fail, ok, publishContent, zodFail } from "./shared";

function replacedIds(before: Record<string, unknown> | null, after: Record<string, unknown>, keys: string[]) {
  if (!before) return [];
  return keys
    .map((k) => {
      const prev = (before[k] as { publicId?: string } | null)?.publicId;
      const next = (after[k] as { publicId?: string } | null)?.publicId;
      return prev && prev !== next ? prev : "";
    })
    .filter(Boolean);
}

export async function saveProfile(input: ProfileInput): Promise<ActionResult> {
  try {
    await requireAdmin();
    const parsed = profileSchema.safeParse(input);
    if (!parsed.success) return zodFail(parsed.error);
    const data = {
      ...parsed.data,
      software: parsed.data.software.filter(Boolean),
      skills: parsed.data.skills.filter(Boolean),
      languages: parsed.data.languages.filter(Boolean),
    };
    await connectDB();
    const before = await ProfileModel.findOne({ key: "main" }).lean();
    await ProfileModel.updateOne({ key: "main" }, { $set: data }, { upsert: true });
    await destroyAssets(replacedIds(before, data, ["portrait"]));
    await destroyAssets(replacedIds(before, data, ["cv"]), "raw");
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function saveSettings(input: SettingsInput): Promise<ActionResult> {
  try {
    await requireAdmin();
    const parsed = settingsSchema.safeParse(input);
    if (!parsed.success) return zodFail(parsed.error);
    await connectDB();
    const before = await SettingsModel.findOne({ key: "main" }).lean();
    await SettingsModel.updateOne({ key: "main" }, { $set: parsed.data }, { upsert: true });
    await destroyAssets(replacedIds(before, parsed.data, ["logo", "favicon", "heroImage"]));
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function saveFeatured(ids: string[]): Promise<ActionResult> {
  try {
    await requireAdmin();
    if (!Array.isArray(ids) || ids.length > 100 || !ids.every(isValidObjectId)) return fail("Invalid selection.");
    await connectDB();
    await SettingsModel.updateOne(
      { key: "main" },
      { $set: { featuredProjectIds: [...new Set(ids)] } },
      { upsert: true },
    );
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

/** The typographic opening of the homepage. Name, profession and location live in the profile. */
export async function saveHeroText(input: HeroTextInput): Promise<ActionResult> {
  try {
    await requireAdmin();
    const parsed = heroTextSchema.safeParse(input);
    if (!parsed.success) return zodFail(parsed.error);
    const { heading, layout, exploreLabel, drawing, name, title, location } = parsed.data;
    const lines = heading
      .split("\n")
      .map((l) => l.trim())
      .filter(Boolean)
      .join("\n");
    await connectDB();
    await SettingsModel.updateOne(
      { key: "main" },
      { $set: { heroHeading: lines, heroLayout: layout, heroExploreLabel: exploreLabel, heroDrawing: drawing } },
      { upsert: true },
    );
    await ProfileModel.updateOne({ key: "main" }, { $set: { name, title, location } }, { upsert: true });
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

/** The project showcase below the opening: order, image choices and focal points. */
export async function saveShowcase(input: ShowcaseInput): Promise<ActionResult> {
  try {
    await requireAdmin();
    const parsed = showcaseSchema.safeParse(input);
    if (!parsed.success) return zodFail(parsed.error);
    const { items } = parsed.data;
    await connectDB();
    const ids = items.map((i) => i.projectId);
    if ((await ProjectModel.countDocuments({ _id: { $in: ids } })) !== ids.length) {
      return fail("One of the selected projects no longer exists. Reload the page and try again.");
    }
    const before = await SettingsModel.findOne({ key: "main" }).select("heroProjects").lean();
    const heroProjects = items.map(({ projectId, ...rest }) => ({ project: projectId, ...rest }));
    // The former carousel's autoplay is switched off so it can never return unexpectedly.
    await SettingsModel.updateOne({ key: "main" }, { $set: { heroProjects, heroAutoplay: false } }, { upsert: true });
    // Remove custom hero uploads that are no longer used.
    const used = new Set(items.flatMap((i) => [i.image?.publicId, i.mobileImage?.publicId]).filter(Boolean));
    const previous = (before?.heroProjects ?? []).flatMap((h) => [h.image?.publicId, h.mobileImage?.publicId]);
    await destroyAssets(previous.filter((id): id is string => !!id && !used.has(id)));
    publishContent();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}

export async function changePassword(input: {
  current: string;
  next: string;
  confirm: string;
}): Promise<ActionResult> {
  try {
    const session = await requireAdmin();
    const parsed = passwordSchema.safeParse(input);
    if (!parsed.success) return zodFail(parsed.error);
    await connectDB();
    const user = await UserModel.findById(session.user!.id);
    if (!user || !(await bcrypt.compare(parsed.data.current, user.passwordHash))) {
      return fail("Current password is incorrect.", { current: "Incorrect password" });
    }
    user.passwordHash = await bcrypt.hash(parsed.data.next, 12);
    await user.save();
    return ok(undefined);
  } catch (err) {
    return fail(errorMessage(err));
  }
}
