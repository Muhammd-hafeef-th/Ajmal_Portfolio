/**
 * Prepares an empty database: the designer's profile (from the CV), website
 * settings, categories and the admin account. It creates no projects; for
 * demonstration projects use `npm run seed:portfolio`.
 *
 *   npm run seed            – only fills what is empty; never overwrites
 *   npm run seed -- --reset – local databases only: wipes projects, categories,
 *                             profile and settings first
 */
import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { CategoryModel, ProfileModel, ProjectModel, SettingsModel, UserModel } from "../src/lib/models";
import { defaultProfile, defaultSettings } from "../src/lib/defaults";

const reset = process.argv.includes("--reset");

const CATEGORIES = ["Residential", "Commercial", "Hospitality", "Office", "Exterior"];

/**
 * Writes here bypass the site's data cache, so clear Next's on-disk cache to
 * make the new content show up. A running server also keeps a copy in
 * memory: restart it after seeding.
 */
async function clearNextDataCache() {
  const { rm } = await import("node:fs/promises");
  for (const dir of [".next/cache/fetch-cache", ".next/dev/cache/fetch-cache"]) {
    await rm(dir, { recursive: true, force: true });
  }
}

const slugify = (s: string) =>
  s.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

async function main() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error("MONGODB_URI is not set (see .env.example).");
  await mongoose.connect(uri);
  await Promise.all([CategoryModel.init(), ProjectModel.init(), ProfileModel.init(), SettingsModel.init(), UserModel.init()]);

  if (reset) {
    // A reset is only allowed against a local development server, never a hosted cluster.
    const host = new URL(uri.replace(/^mongodb(\+srv)?:/, "http:")).hostname;
    if (!["127.0.0.1", "localhost"].includes(host)) {
      throw new Error("--reset only runs against a local MongoDB (127.0.0.1 / localhost). Nothing was changed.");
    }
    await Promise.all([
      CategoryModel.deleteMany({}),
      ProjectModel.deleteMany({}),
      ProfileModel.deleteMany({}),
      SettingsModel.deleteMany({}),
    ]);
    console.log("Cleared existing content.");
  }

  // Categories
  if ((await CategoryModel.countDocuments()) === 0) {
    await CategoryModel.insertMany(CATEGORIES.map((name, order) => ({ name, slug: slugify(name), order })));
    console.log(`Created ${CATEGORIES.length} categories.`);
  }

  // Profile & settings
  if (!(await ProfileModel.exists({ key: "main" }))) {
    await ProfileModel.create({ key: "main", ...defaultProfile });
    console.log("Created profile from CV.");
  }
  if (!(await SettingsModel.exists({ key: "main" }))) {
    await SettingsModel.create({
      key: "main",
      ...defaultSettings,
    });
    console.log("Created website settings.");
  }

  // Admin account
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (email && password) {
    if (password.length < 10) throw new Error("ADMIN_PASSWORD must be at least 10 characters.");
    if (!(await UserModel.exists({ email }))) {
      await UserModel.create({ email, passwordHash: await bcrypt.hash(password, 12) });
      console.log("Created the admin account.");
    }
  } else {
    console.log("ADMIN_EMAIL / ADMIN_PASSWORD not set — skipped admin account.");
  }

  await mongoose.disconnect();
  if (!process.env.SEED_SKIP_CACHE_CLEAR) {
    await clearNextDataCache();
    console.log("Cleared the Next.js data cache — restart `npm run dev` if it is running.");
  }
  console.log("Done.");
}

main().catch(async (err) => {
  console.error(err);
  await mongoose.disconnect();
  process.exit(1);
});
