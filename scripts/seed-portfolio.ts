/**
 * Creates (or refreshes) the three demonstration projects, with their media in
 * Cloudinary, without touching anything else.
 *
 *   npm run seed:portfolio -- --dry-run            report what would happen, change nothing
 *   npm run seed:portfolio -- --db <name>          create / update the demo projects
 *   npm run seed:portfolio -- --db <name> --remove --yes
 *                                                  delete the demo project records (media is kept)
 *   npm run seed:portfolio -- --db <name> --remove --remove-media --yes
 *                                                  also delete the demo media under <folder>/demo/
 *
 * Options: --draft (create as drafts), --publish (publish even if the site URL is not local).
 *
 * Safety:
 * - --db must name the database the connection actually uses; admin, local,
 *   config and sample_* databases are refused.
 * - Only documents with isDemo: true and a known demoKey are written or
 *   removed; a real project using a demo slug stops the run before any change.
 * - Media goes to <CLOUDINARY_FOLDER>/demo/<slug>/<name>, with fixed public ids:
 *   existing uploads are reused, never duplicated. Plans are re-uploaded only
 *   when their file changed.
 * - Settings are created when missing. An existing showcase is replaced only
 *   when it is empty or lists nothing but demo (or deleted) projects.
 * - A JSON backup of every document it changes is written to .backups/ first.
 * - Secrets are never printed.
 */
import mongoose from "mongoose";
import { v2 as cloudinary } from "cloudinary";
import { createHash } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { CategoryModel, ProjectModel, SettingsModel } from "../src/lib/models";
import { defaultSettings } from "../src/lib/defaults";
import {
  DEMO_PROJECTS,
  demoAssetPath,
  demoImageKey,
  unsplashUrl,
  type DemoImage,
  type DemoProject,
} from "./portfolio/demo-content";

/* ── Arguments ─────────────────────────────────────────── */

const args = process.argv.slice(2);
const flag = (name: string) => args.includes(name);
const option = (name: string) => {
  const i = args.indexOf(name);
  return i >= 0 ? args[i + 1] : undefined;
};
const DRY = flag("--dry-run");
const REMOVE = flag("--remove");
const REMOVE_MEDIA = flag("--remove-media");
const YES = flag("--yes");
const DB_ARG = option("--db");

const PLAN_DIR = path.join(process.cwd(), "scripts", "portfolio", "plans");
const DEMO_TAG = "ajmal-portfolio-demo";

const log = (s = "") => console.log(s);
const fail = (s: string): never => {
  throw new Error(s);
};

/* ── Environment ───────────────────────────────────────── */

function describeMongo(uri: string) {
  // Only the host type and a masked host are shown; never the URI or credentials.
  try {
    const host = new URL(uri.replace(/^mongodb(\+srv)?:/, "http:")).hostname;
    const atlas = host.endsWith(".mongodb.net");
    const parts = host.split(".");
    const masked = atlas && parts.length > 2 ?`${parts[0]}.${"*".repeat(5)}.${parts.slice(2).join(".")}` : host;
    return { atlas, host: masked, local: /^(127\.0\.0\.1|localhost)$/.test(host) };
  } catch {
    return { atlas: false, host: "(unparsed)", local: false };
  }
}

function siteIsLocal() {
  const url = process.env.NEXT_PUBLIC_SITE_URL || "";
  return !url || /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/.test(url);
}

/* ── Cloudinary ────────────────────────────────────────── */

type Remote = { publicId: string; url: string; width: number; height: number; md5?: string };

const folder = (process.env.CLOUDINARY_FOLDER || "ajmal-portfolio").replace(/\/+$/, "");
const publicIdOf = (p: DemoProject, img: DemoImage) => `${folder}/${demoAssetPath(p, img)}`;

async function md5(file: string) {
  return createHash("md5").update(await readFile(file)).digest("hex");
}

/** Existing demo assets for one project, by public id. */
async function existingAssets(p: DemoProject): Promise<Map<string, Remote>> {
  const ids = p.images.map((img) => publicIdOf(p, img));
  const res = await cloudinary.api.resources_by_ids(ids, { resource_type: "image", type: "upload", context: true, max_results: 100 });
  const map = new Map<string, Remote>();
  for (const r of res.resources as Array<Record<string, unknown>>) {
    const ctx = (r.context as { custom?: Record<string, string> } | undefined)?.custom ?? {};
    map.set(String(r.public_id), {
      publicId: String(r.public_id),
      url: String(r.secure_url),
      width: Number(r.width),
      height: Number(r.height),
      md5: ctx.source_md5,
    });
  }
  return map;
}

async function upload(p: DemoProject, img: DemoImage, replace: boolean): Promise<Remote> {
  const publicId = publicIdOf(p, img);
  const isPlan = "plan" in img.source;
  const source = isPlan ? path.join(PLAN_DIR, (img.source as { plan: string }).plan) : unsplashUrl((img.source as { unsplash: string }).unsplash);
  const context: Record<string, string> = {
    alt: img.alt.replace(/[|=]/g, " "),
    demo: "true",
    source: isPlan ? "Original conceptual plan illustration" : `Unsplash photo ${(img.source as { unsplash: string }).unsplash} (Unsplash License)`,
  };
  if (isPlan) context.source_md5 = await md5(source);
  const res = await cloudinary.uploader.upload(source, {
    public_id: publicId,
    asset_folder: `${folder}/demo/${p.slug}`,
    resource_type: "image",
    overwrite: replace,
    invalidate: replace,
    unique_filename: false,
    use_filename: false,
    tags: [DEMO_TAG, `${DEMO_TAG}-${p.slug}`],
    context,
  });
  if (res.public_id !== publicId) {
    fail(`Cloudinary stored ${img.name} as an unexpected public id; stopping (check the account's folder mode).`);
  }
  return { publicId, url: res.secure_url, width: res.width, height: res.height, md5: context.source_md5 };
}

async function pool<T>(items: T[], size: number, fn: (item: T) => Promise<void>) {
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(size, items.length) }, async () => {
      while (i < items.length) await fn(items[i++]);
    }),
  );
}

/** An optimised delivery URL, as the site requests it. */
const deliveryUrl = (url: string) => url.replace("/image/upload/", "/image/upload/f_auto,q_auto,w_1200/");

/* ── Main ──────────────────────────────────────────────── */

async function main() {
  for (const key of ["MONGODB_URI", "CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]) {
    if (!process.env[key]) fail(`${key} is not set (see .env.example).`);
  }
  if (!folder || folder.includes("..") || folder.startsWith("/")) fail("CLOUDINARY_FOLDER is not a safe folder name.");

  const uri = process.env.MONGODB_URI!;
  const mongo = describeMongo(uri);
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 15000 });
  const dbName = mongoose.connection.db!.databaseName;

  log(`Mode:        ${DRY ? "dry run (no changes)" : REMOVE ? "remove demo projects" : "create / update demo projects"}`);
  log(`Database:    ${dbName} on ${mongo.atlas ? "MongoDB Atlas" : mongo.local ? "a local server" : "a MongoDB server"} (${mongo.host})`);

  if (["admin", "local", "config"].includes(dbName) || dbName.startsWith("sample_")) {
    fail(`Refusing to write to the "${dbName}" database.`);
  }
  if (!DRY && DB_ARG !== dbName) {
    fail(`Pass --db ${dbName} to confirm the target database${DB_ARG ? ` (you passed "${DB_ARG}")` : ""}.`);
  }
  if (DRY && DB_ARG && DB_ARG !== dbName) fail(`--db ${DB_ARG} does not match the connected database "${dbName}".`);

  cloudinary.config({
    cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
    api_key: process.env.CLOUDINARY_API_KEY,
    api_secret: process.env.CLOUDINARY_API_SECRET,
    secure: true,
  });
  await cloudinary.api.ping();
  log(`Cloudinary:  cloud "${process.env.CLOUDINARY_CLOUD_NAME}", folder ${folder}/demo/ (connection ok)`);
  log();

  await Promise.all([CategoryModel.init(), ProjectModel.init(), SettingsModel.init()]);

  if (REMOVE) return remove(dbName);

  /* Pre-flight: nothing is written unless every check passes. */
  const existing = new Map<string, mongoose.mongo.WithId<Record<string, unknown>>>();
  for (const p of DEMO_PROJECTS) {
    const bySlug = await ProjectModel.findOne({ slug: p.slug }).lean();
    if (bySlug && (bySlug.isDemo !== true || bySlug.demoKey !== p.demoKey)) {
      fail(`A non-demo project already uses the slug "${p.slug}". Nothing was changed.`);
    }
    const byKey = await ProjectModel.findOne({ demoKey: p.demoKey, isDemo: true }).lean();
    if (byKey) existing.set(p.demoKey, byKey as never);
  }
  for (const p of DEMO_PROJECTS) {
    for (const img of p.images) {
      if (!("plan" in img.source)) continue;
      const file = img.source.plan;
      await readFile(path.join(PLAN_DIR, file)).catch(() => fail(`Missing plan file ${file}`));
    }
  }

  const settings = await SettingsModel.findOne({ key: "main" }).lean();
  const showcaseIds = (settings?.heroProjects ?? []).map((h) => String(h.project));
  const liveShowcase = showcaseIds.length
    ? await ProjectModel.find({ _id: { $in: showcaseIds }, isDemo: { $ne: true } }).select("_id").lean()
    : [];
  const replaceShowcase = !settings || liveShowcase.length === 0;

  /* Media plan. */
  const remote = new Map<string, Remote>();
  const toUpload: { p: DemoProject; img: DemoImage; replace: boolean }[] = [];
  for (const p of DEMO_PROJECTS) {
    const found = await existingAssets(p);
    for (const img of p.images) {
      const id = publicIdOf(p, img);
      const have = found.get(id);
      if ("plan" in img.source) {
        const hash = await md5(path.join(PLAN_DIR, img.source.plan));
        if (have && have.md5 === hash) remote.set(id, have);
        else toUpload.push({ p, img, replace: Boolean(have) });
      } else if (have) remote.set(id, have);
      else toUpload.push({ p, img, replace: false });
    }
  }

  const status: "draft" | "published" = flag("--draft") ? "draft" : siteIsLocal() || flag("--publish") ? "published" : "draft";

  log("Plan:");
  for (const p of DEMO_PROJECTS) {
    const n = p.images.length;
    const photos = p.images.filter((i) => "unsplash" in i.source).length;
    const pending = toUpload.filter((u) => u.p === p).length;
    log(
      `  ${existing.has(p.demoKey) ? "update" : "create"}  ${p.title.padEnd(24)} ${photos} photos + ${n - photos} plan · ` +
        `${n - pending} media reused, ${pending} to upload${existing.has(p.demoKey) ? "" : ` · status ${status}`}`,
    );
  }
  log(`  categories: ensure ${[...new Set(DEMO_PROJECTS.map((p) => p.category))].join(", ")} exist (nothing deleted)`);
  log(
    `  settings:   ${!settings ? "create with defaults and the demo showcase" : replaceShowcase ? "set the homepage showcase to the demo projects" : "keep the existing showcase (it lists real projects)"}`,
  );
  log();

  if (DRY) {
    log("Dry run: nothing was changed.");
    return;
  }

  /* Uploads. Failures stop the run before the database is touched; run again to resume. */
  const failures: string[] = [];
  await pool(toUpload, 3, async ({ p, img, replace }) => {
    try {
      const r = await upload(p, img, replace);
      remote.set(r.publicId, r);
      log(`  uploaded  ${r.publicId}`);
    } catch (e) {
      failures.push(`${publicIdOf(p, img)}: ${e instanceof Error ? e.message : String(e)}`);
    }
  });
  if (failures.length) {
    log();
    for (const f of failures) log(`  failed    ${f}`);
    fail(`${failures.length} upload(s) failed. The database was not changed; run the command again to retry.`);
  }

  /* Backup of everything about to change. */
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const backupDir = path.join(process.cwd(), ".backups");
  await mkdir(backupDir, { recursive: true });
  const backupFile = path.join(backupDir, `seed-portfolio-${dbName}-${stamp}.json`);
  await writeFile(
    backupFile,
    JSON.stringify({ database: dbName, at: new Date().toISOString(), demoProjects: [...existing.values()], settings }, null, 2),
  );
  log(`Backup:      ${path.relative(process.cwd(), backupFile)}`);

  /* Categories: upsert by slug, never delete. */
  const catIds = new Map<string, mongoose.Types.ObjectId>();
  let nextCatOrder = (await CategoryModel.findOne().sort({ order: -1 }).lean())?.order ?? -1;
  for (const name of new Set(DEMO_PROJECTS.map((p) => p.category))) {
    const slug = name.toLowerCase();
    const cat =
      (await CategoryModel.findOne({ slug }).lean()) ??
      (await CategoryModel.create({ name, slug, order: ++nextCatOrder })).toObject();
    catIds.set(name, cat._id as mongoose.Types.ObjectId);
  }

  /* Projects: upsert by demoKey. */
  let nextOrder = (await ProjectModel.findOne().sort({ order: -1 }).lean())?.order ?? -1;
  const projectIds = new Map<string, mongoose.Types.ObjectId>();
  for (const p of DEMO_PROJECTS) {
    const images = p.images.map((img) => {
      const r = remote.get(publicIdOf(p, img))!;
      return {
        key: demoImageKey(p, img),
        url: r.url,
        publicId: r.publicId,
        width: r.width,
        height: r.height,
        alt: img.alt,
        layout: img.layout,
        label: img.label ?? "",
      };
    });
    const fields = {
      title: p.title,
      category: catIds.get(p.category) ?? null,
      location: p.location,
      year: p.year,
      area: p.area,
      role: p.role,
      credits: p.credits,
      description: p.description,
      images,
      coverKey: images[0].key,
    };
    const prior = existing.get(p.demoKey);
    if (prior) {
      // Status and order stay as the admin left them.
      await ProjectModel.updateOne({ _id: prior._id, isDemo: true, demoKey: p.demoKey }, { $set: fields });
      projectIds.set(p.demoKey, prior._id as unknown as mongoose.Types.ObjectId);
      log(`  updated   ${p.title}`);
    } else {
      const doc = await ProjectModel.create({ ...fields, slug: p.slug, status, order: ++nextOrder, isDemo: true, demoKey: p.demoKey });
      projectIds.set(p.demoKey, doc._id);
      log(`  created   ${p.title} (${status})`);
    }
  }

  /* Settings: the homepage showcase. */
  const showcase = DEMO_PROJECTS.map((p) => ({
    project: projectIds.get(p.demoKey)!,
    imageKey: `${p.demoKey}-${p.showcase.image}`,
    image: null,
    focal: p.showcase.focal,
    mobileImageKey: "",
    mobileImage: null,
    mobileFocal: p.showcase.mobileFocal,
  }));
  if (!settings) {
    const { heroProjects: _h, featuredProjectIds: _f, ...rest } = defaultSettings;
    void _h;
    void _f;
    await SettingsModel.create({ ...rest, key: "main", heroProjects: showcase, featuredProjectIds: [], heroAutoplay: false });
    log("  created   website settings with the demo showcase");
  } else if (replaceShowcase) {
    await SettingsModel.updateOne({ key: "main" }, { $set: { heroProjects: showcase, heroAutoplay: false } });
    log("  updated   homepage showcase");
  } else {
    log("  kept      the existing showcase (it lists real projects)");
  }

  /* Verify what was written and that every image is delivered. */
  log();
  log("Verifying…");
  const problems: string[] = [];
  for (const p of DEMO_PROJECTS) {
    const doc = await ProjectModel.findOne({ demoKey: p.demoKey }).lean();
    if (!doc) {
      problems.push(`${p.title}: not found after writing`);
      continue;
    }
    if (doc.isDemo !== true) problems.push(`${p.title}: isDemo is not set`);
    if (doc.images.length !== p.images.length) problems.push(`${p.title}: expected ${p.images.length} images, found ${doc.images.length}`);
    if (doc.images.some((i) => !i.publicId?.startsWith(`${folder}/demo/`))) problems.push(`${p.title}: an image is outside ${folder}/demo/`);
    await pool(doc.images, 4, async (img) => {
      const res = await fetch(deliveryUrl(img.url), { method: "HEAD" });
      if (!res.ok) problems.push(`${p.title}: ${img.key} returned HTTP ${res.status}`);
    });
  }
  const after = await SettingsModel.findOne({ key: "main" }).lean();
  if (replaceShowcase) {
    const ids = (after?.heroProjects ?? []).map((h) => String(h.project));
    if (DEMO_PROJECTS.some((p) => !ids.includes(String(projectIds.get(p.demoKey))))) problems.push("settings: showcase is incomplete");
  }
  const demoCount = await ProjectModel.countDocuments({ isDemo: true });
  if (problems.length) {
    for (const pr of problems) log(`  problem   ${pr}`);
    fail("Verification failed.");
  }
  log(`  ok        ${DEMO_PROJECTS.length} demo projects, ${DEMO_PROJECTS.reduce((n, p) => n + p.images.length, 0)} images delivered, ${demoCount} demo record(s) in total`);

  await clearNextDataCache();
  log();
  log("Done. Cleared the Next.js data cache; restart a running dev server to see the changes.");
}

/* ── Removal ───────────────────────────────────────────── */

async function remove(dbName: string) {
  const keys = DEMO_PROJECTS.map((p) => p.demoKey);
  const docs = await ProjectModel.find({ isDemo: true, demoKey: { $in: keys } }).lean();
  const ids = docs.map((d) => d._id);
  const media = DEMO_PROJECTS.flatMap((p) => p.images.map((img) => publicIdOf(p, img)));

  log(`Would delete ${docs.length} demo project record(s): ${docs.map((d) => d.title).join(", ") || "none"}`);
  log("and remove them from the homepage settings.");
  if (REMOVE_MEDIA) log(`Would delete ${media.length} Cloudinary image(s) under ${folder}/demo/ (only these fixed public ids).`);
  else log("Cloudinary media is kept (add --remove-media to delete it).");
  if (DRY || !YES) {
    log();
    log(DRY ? "Dry run: nothing was changed." : "Add --yes to confirm.");
    return;
  }

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  await mkdir(path.join(process.cwd(), ".backups"), { recursive: true });
  const backup = path.join(process.cwd(), ".backups", `seed-portfolio-remove-${dbName}-${stamp}.json`);
  await writeFile(backup, JSON.stringify({ database: dbName, projects: docs, settings: await SettingsModel.findOne({ key: "main" }).lean() }, null, 2));
  log(`Backup:      ${path.relative(process.cwd(), backup)}`);

  if (ids.length) {
    await SettingsModel.updateOne(
      { key: "main" },
      { $pull: { heroProjects: { project: { $in: ids } }, featuredProjectIds: { $in: ids } } },
    );
    const res = await ProjectModel.deleteMany({ _id: { $in: ids }, isDemo: true, demoKey: { $in: keys } });
    log(`  deleted   ${res.deletedCount} project record(s)`);
  }
  if (REMOVE_MEDIA) {
    const safe = media.filter((id) => id.startsWith(`${folder}/demo/`));
    for (let i = 0; i < safe.length; i += 100) {
      const res = await cloudinary.api.delete_resources(safe.slice(i, i + 100), { resource_type: "image", type: "upload", invalidate: true });
      const deleted = Object.values(res.deleted as Record<string, string>).filter((v) => v === "deleted").length;
      log(`  deleted   ${deleted} Cloudinary image(s)`);
    }
  }
  await clearNextDataCache();
  log("Done.");
}

/** Writes bypass the site's data cache; clear Next's on-disk copies so new content shows. */
async function clearNextDataCache() {
  for (const dir of [".next/cache/fetch-cache", ".next/dev/cache/fetch-cache", ".next-review/dev/cache/fetch-cache"]) {
    await rm(dir, { recursive: true, force: true });
  }
}

main()
  .catch((err) => {
    console.error(`\nStopped: ${err instanceof Error ? err.message : String(err)}`);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
