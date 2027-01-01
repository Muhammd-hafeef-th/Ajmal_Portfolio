/**
 * Controlled Cloudinary integration check, against the real account but in a
 * disposable folder, with a throwaway in-memory database.
 *
 *   npm run test:cloudinary
 *
 * - The site runs with CLOUDINARY_FOLDER=<your folder>/e2e-test, so every
 *   upload lands there and the app can only ever delete inside that folder
 *   (destroyAssets refuses other prefixes). Real and demo media are out of reach.
 * - MongoDB is an in-memory server started for this run; Atlas is never used.
 * - At the end, everything under <folder>/e2e-test/ is listed and deleted by
 *   exact public id, then the empty folders are removed.
 * - Credentials come from .env.local and are never printed.
 */
import { spawn, spawnSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { v2 as cloudinary } from "cloudinary";
import mongoose from "mongoose";
import { MongoMemoryServer } from "mongodb-memory-server";
import { chromium } from "playwright";
import { makeVideo } from "../e2e/fixtures/make-videos.mjs";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const PORT = Number(process.env.CLD_TEST_PORT) || 3101;
const BASE = `http://localhost:${PORT}`;
const ADMIN = { email: "cld-test@example.test", password: "cld-test-password-1234" };
const FIXTURES = path.join(ROOT, "tests/e2e/fixtures");
const fixture = (f) => path.join(FIXTURES, f);

for (const k of ["CLOUDINARY_CLOUD_NAME", "CLOUDINARY_API_KEY", "CLOUDINARY_API_SECRET"]) {
  if (!process.env[k]) {
    console.error(`${k} is not set; run with the Cloudinary variables in .env.local.`);
    process.exit(1);
  }
}
const BASE_FOLDER = (process.env.CLOUDINARY_FOLDER || "ajmal-portfolio").replace(/\/+$/, "");
const TEST_FOLDER = `${BASE_FOLDER}/e2e-test`;
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
  secure: true,
});

const log = (...a) => console.log(...a);
let failures = 0;
const checks = [];
function check(cond, message) {
  checks.push([!!cond, message]);
  log(`  ${cond ? "✓" : "✗"} ${message}`);
  if (!cond) failures++;
}

const RESOURCE_TYPES = ["image", "video", "raw"];
async function listTestAssets(resource_type = "image") {
  const ids = [];
  let next;
  do {
    const res = await cloudinary.api.resources({ type: "upload", resource_type, prefix: `${TEST_FOLDER}/`, max_results: 500, next_cursor: next });
    ids.push(...res.resources.map((r) => r.public_id));
    next = res.next_cursor;
  } while (next);
  return ids;
}
async function deleteTestAssets() {
  let count = 0;
  for (const resource_type of RESOURCE_TYPES) {
    const ids = (await listTestAssets(resource_type)).filter((id) => id.startsWith(`${TEST_FOLDER}/`));
    for (let i = 0; i < ids.length; i += 100) {
      await cloudinary.api.delete_resources(ids.slice(i, i + 100), { resource_type, type: "upload", invalidate: true });
    }
    count += ids.length;
  }
  return count;
}
async function exists(publicId, resource_type = "image") {
  try {
    await cloudinary.api.resource(publicId, { resource_type });
    return true;
  } catch {
    return false;
  }
}
const waitFor = async (url, ms = 180_000) => {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    try {
      if ((await fetch(url)).status < 500) return;
    } catch {}
    await new Promise((r) => setTimeout(r, 1000));
  }
  throw new Error(`Timed out waiting for ${url}`);
};
function killTree(child) {
  if (!child || child.exitCode !== null) return;
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGTERM");
}

log(`Cloudinary: cloud "${process.env.CLOUDINARY_CLOUD_NAME}", disposable folder ${TEST_FOLDER}/`);
await cloudinary.api.ping();
const leftovers = await deleteTestAssets();
if (leftovers) log(`  removed ${leftovers} leftover asset(s) from an earlier run`);

for (const dir of ["cache/fetch-cache", "dev/cache/fetch-cache"]) rmSync(path.join(ROOT, ".next-e2e", dir), { recursive: true, force: true });
const TSCONFIG = path.join(ROOT, "tsconfig.json");
const tsconfigBefore = readFileSync(TSCONFIG, "utf8");

const mongo = await MongoMemoryServer.create();
const MONGODB_URI = mongo.getUri("portfolio_cld_test");
const env = {
  ...process.env,
  NODE_ENV: "development",
  MONGODB_URI,
  AUTH_SECRET: randomBytes(32).toString("hex"),
  ADMIN_EMAIL: ADMIN.email,
  ADMIN_PASSWORD: ADMIN.password,
  NEXT_PUBLIC_SITE_URL: BASE,
  NEXT_DIST_DIR: ".next-e2e",
  CLOUDINARY_FOLDER: TEST_FOLDER,
  SEED_SKIP_CACHE_CLEAR: "1",
  NEXT_TELEMETRY_DISABLED: "1",
};

let server;
let browser;
let chrome;
const TMP = mkdtempSync(path.join(os.tmpdir(), "cld-video-"));
try {
  const seed = spawnSync(process.execPath, [path.join(ROOT, "node_modules/tsx/dist/cli.mjs"), "scripts/seed.ts"], { cwd: ROOT, env, encoding: "utf8" });
  if (seed.status !== 0) throw new Error(`Seed failed:\n${seed.stderr}`);

  log(`› Starting Next.js on ${BASE}…`);
  server = spawn(process.execPath, [path.join(ROOT, "node_modules/next/dist/bin/next"), "dev", "--port", String(PORT)], { cwd: ROOT, env, stdio: ["ignore", "pipe", "pipe"] });
  let serverLog = "";
  server.stdout.on("data", (d) => (serverLog += d));
  server.stderr.on("data", (d) => (serverLog += d));
  await waitFor(`${BASE}/`);

  browser = await chromium.launch();
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  const page = await context.newPage();
  page.on("dialog", (d) => d.accept());
  await mongoose.connect(MONGODB_URI);
  const projects = mongoose.connection.db.collection("projects");

  log("\n■ access");
  const anon = await page.request.post(`${BASE}/api/upload/sign`, { data: { kind: "image" } });
  check(anon.status() === 401, `signing an upload without a session is refused (${anon.status()})`);

  await page.goto(`${BASE}/admin/login`);
  await page.fill('input[name="email"]', ADMIN.email);
  await page.fill('input[name="password"]', ADMIN.password);
  await page.click('button[type="submit"]');
  await page.waitForURL(`${BASE}/admin`);

  log("\n■ upload: cover, gallery, portrait and a plan (PNG)");
  await page.goto(`${BASE}/admin/projects/new`);
  await page.fill('input[name="title"]', "Cloudinary Check");
  await page.fill('textarea[name="description"]', "Disposable project for the Cloudinary integration check.");
  const files = ["1600585154084-4e5fe7c39198.jpg", "1600607687939-ce8a6c25118c.jpg", "1600607687644-c7171b42498f.jpg", "1600607686527-6fb886090705.jpg", "courtyard-residence-plan.png"];
  await page.setInputFiles('input[type="file"][multiple]', files.map(fixture));
  await page.waitForFunction(() => document.querySelectorAll('select[aria-label="Layout"]').length === 5, null, { timeout: 120000 });
  await page.locator('select[aria-label="Layout"]').nth(4).selectOption("drawing");
  await page.locator('input[aria-label="Section label"]').nth(4).fill("Spatial Planning");
  const previews = await page.locator("ul img, [class*=grid] img").evaluateAll((imgs) => imgs.map((i) => i.currentSrc || i.src));
  check(previews.some((s) => s.includes("res.cloudinary.com")), "admin previews are delivered by Cloudinary");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.waitForURL(/\/admin\/projects\/[a-f0-9]{24}\?created=1/, { timeout: 30000 });
  const editUrl = page.url().split("?")[0];
  let doc = await projects.findOne({ slug: "cloudinary-check" });
  check(doc?.images.length === 5, `5 images saved (${doc?.images.length})`);
  check(doc.images.every((i) => i.publicId.startsWith(`${TEST_FOLDER}/images/`)), "every image has a public id in the disposable folder");
  check(doc.images.every((i) => i.url.startsWith("https://res.cloudinary.com/")), "every image URL is a Cloudinary URL");
  const portrait = doc.images[3];
  check(portrait.layout === "portrait" && portrait.height > portrait.width, "portrait detected and laid out as portrait");
  check(doc.images[4].layout === "drawing" && doc.images[4].url.endsWith(".png"), "plan stored as a PNG drawing");

  log("\n■ replace and reorder");
  const oldId = doc.images[1].publicId;
  const replaceInput = page.locator('input[type="file"]:not([multiple])');
  await page.locator("button", { hasText: "Replace" }).nth(1).evaluate((b) => b.click());
  await replaceInput.setInputFiles(fixture("1604014237800-1c9102c219da.jpg"));
  await page.waitForFunction(() => !document.body.textContent.includes("Replacing —"), null, { timeout: 60000 });
  await page.getByRole("button", { name: "Move later" }).first().click();
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.getByText("Saved as draft.").waitFor({ timeout: 30000 });
  const before = doc;
  doc = await projects.findOne({ slug: "cloudinary-check" });
  const replaced = doc.images.find((i) => i.key === before.images[1].key);
  check(replaced && replaced.publicId !== oldId, "replaced image has a new public id");
  check(doc.images[0].key === before.images[1].key && doc.images[1].key === before.images[0].key, "order saved");
  await new Promise((r) => setTimeout(r, 1500));
  check(!(await exists(oldId)), "the replaced upload was deleted from Cloudinary");

  log("\n■ public delivery");
  await page.goto(editUrl);
  await page.getByRole("button", { name: "Publish" }).click();
  await page.getByText("Published.", { exact: true }).waitFor({ timeout: 30000 });
  const view = await browser.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2 });
  await view.goto(`${BASE}/projects/cloudinary-check`);
  const imgs = await view.locator("article img").evaluateAll((list) => list.map((i) => ({ src: i.getAttribute("src"), srcset: i.getAttribute("srcset") || "" })));
  const cld = imgs.filter((i) => i.src?.includes("res.cloudinary.com"));
  check(cld.length >= 5, `project page images come from Cloudinary (${cld.length})`);
  check(cld.every((i) => /\/upload\/f_auto,q_(auto[^,/]*|\d+),c_limit,w_\d+\//.test(i.src)), "optimised delivery: f_auto, automatic or fixed quality, width limit");
  check(cld.every((i) => i.srcset.split(",").length >= 3), "responsive srcset with several widths");
  const sample = cld[0].src;
  const res = await fetch(sample, { headers: { accept: "image/avif,image/webp,image/*" } });
  check(res.ok && /image\/(avif|webp)/.test(res.headers.get("content-type") || ""), `served as ${res.headers.get("content-type")}`);
  const drawingFit = await view.locator("figure img").first().evaluate((i) => getComputedStyle(i).objectFit);
  check(drawingFit === "contain", "plan shown whole (object-fit: contain)");
  await view.close();

  log("\n■ refused formats");
  const sign = await (await page.request.post(`${BASE}/api/upload/sign`, { data: { kind: "image" } })).json();
  const form = new FormData();
  for (const [k, v] of Object.entries(sign.fields)) form.append(k, String(v));
  form.append("file", new Blob(['<svg xmlns="http://www.w3.org/2000/svg"><rect width="10" height="10"/></svg>'], { type: "image/svg+xml" }), "x.svg");
  const svg = await fetch(sign.url, { method: "POST", body: form });
  check(svg.status >= 400, `Cloudinary refuses an SVG on a signed image upload (${svg.status})`);
  const tampered = new FormData();
  for (const [k, v] of Object.entries(sign.fields)) tampered.append(k, k === "folder" ? `${BASE_FOLDER}/elsewhere` : String(v));
  tampered.append("file", new Blob([readFileSync(fixture("1600585152220-90363fe7e115.jpg"))], { type: "image/jpeg" }), "x.jpg");
  const moved = await fetch(sign.url, { method: "POST", body: tampered });
  check(moved.status === 401 || moved.status === 400, `a signature cannot be reused for another folder (${moved.status})`);

  log("\n■ deletion (disposable project only)");
  const ids = doc.images.map((i) => i.publicId);
  await page.goto(editUrl);
  await page.getByRole("button", { name: "Delete project" }).click();
  await page.waitForURL(`${BASE}/admin/projects`);
  await new Promise((r) => setTimeout(r, 2000));
  const remaining = (await Promise.all(ids.map(exists))).filter(Boolean).length;
  check(remaining === 0, `deleting the project removed its ${ids.length} uploads (${remaining} left)`);


  log("\n■ video: signed chunked upload from the browser");
  // A ~14 MB film the encoder cannot compress, so the browser sends it in several 6 MB chunks.
  const bigFile = path.join(TMP, "chunked-walkthrough.webm");
  writeFileSync(bigFile, await makeVideo(browser, { width: 1280, height: 720, seconds: 5, bitrate: 20_000_000, label: "CHUNKED", noise: true }));
  const bigBytes = readFileSync(bigFile).length;
  log(`  (test film: ${(bigBytes / 1024 / 1024).toFixed(1)} MB)`);
  const anonVideo = await fetch(`${BASE}/api/upload/sign`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ kind: "video" }) });
  check(anonVideo.status === 401, `visitors cannot get a video upload signature (${anonVideo.status})`);

  await page.goto(`${BASE}/admin/videos/new`);
  await page.evaluate(() => {
    window.__statuses = [];
    new MutationObserver(() => {
      const s = document.querySelector("[data-upload-status]")?.textContent;
      if (s && window.__statuses.at(-1) !== s) window.__statuses.push(s);
    }).observe(document.body, { subtree: true, childList: true, characterData: true });
  });
  const chunks = [];
  page.on("request", (r) => {
    if (r.url().startsWith("https://api.cloudinary.com/") && r.url().includes("/video/upload")) chunks.push({ range: r.headers()["content-range"], id: r.headers()["x-unique-upload-id"] });
  });
  const uploadStarted = Date.now();
  await page.setInputFiles("[data-video-input]", bigFile);
  await page.getByText("Ready to publish.").waitFor({ timeout: 600_000 });
  const uploadSeconds = Math.round((Date.now() - uploadStarted) / 1000);
  const statuses = await page.evaluate(() => window.__statuses);
  check(chunks.length >= 3 && chunks.every((c) => /^bytes \d+-\d+\/\d+$/.test(c.range ?? "")), `uploaded in ${chunks.length} signed chunks with Content-Range`);
  check(new Set(chunks.map((c) => c.id)).size === 1, "one X-Unique-Upload-Id for every chunk");
  check(chunks.at(-1)?.range?.endsWith(`/${bigBytes}`), "the last chunk completes the file");
  check(statuses.some((x) => /^Uploading — \d+%/.test(x)), `real progress shown (${statuses.filter((x) => x.startsWith("Uploading")).length} updates)`);
  check(statuses.some((x) => x.startsWith("Processing video")), `processing stage shown: ${statuses.map((x) => x.split("—")[0].trim()).filter((x, i, a) => a.indexOf(x) === i).join(" → ")}`);
  log(`  (upload and processing: ${uploadSeconds} s)`);

  await page.fill('input[name="title"]', "Cloudinary Film Check");
  await page.selectOption('select[name="category"]', "architectural-animation");
  // Captions (WebVTT) as a raw file in their own folder.
  const vttFile = path.join(TMP, "captions.vtt");
  writeFileSync(vttFile, "WEBVTT\n\n00:00.000 --> 00:03.000\nThe stair hall at dusk.\n");
  await page.locator('input[type="file"][accept*=".vtt"]').setInputFiles(vttFile);
  await page.getByText("Captions added").waitFor({ timeout: 60000 });
  await page.getByRole("button", { name: "Publish" }).click();
  await page.waitForURL(/\/admin\/videos\/[a-f0-9]{24}\/edit\?created=1/, { timeout: 60000 });
  const filmEdit = page.url().split("?")[0];
  const videos = mongoose.connection.db.collection("videos");
  let film = await videos.findOne({ title: "Cloudinary Film Check" });
  check(film?.source?.publicId?.startsWith(`${TEST_FOLDER}/videos/`), "video stored in the dedicated videos folder");
  check(film.source.bytes === bigBytes && film.source.width === 1280 && film.source.height === 720, "size and dimensions read back from Cloudinary");
  check(film.source.duration > 4 && film.source.duration < 6, `running time recorded (${film.source.duration} s)`);
  check(film.source.processing === "ready" && film.source.hls === true, `ready with adaptive streaming (processing ${film.source.processing}, hls ${film.source.hls})`);
  check(film.captions?.publicId?.startsWith(`${TEST_FOLDER}/video-captions/`), "captions stored in their own folder");
  check(!JSON.stringify(film).includes("base64") && JSON.stringify(film).length < 4000, "only metadata in MongoDB (no file data)");
  const filmAssets = { video: film.source.publicId, captions: film.captions.publicId };

  log("\n■ video: delivery to visitors (Chrome, H.264)");
  chrome = await chromium.launch({ channel: "chrome" }).catch(() => null);
  if (!chrome) log("  (Google Chrome not installed: playback checks use Chromium)");
  const viewer = await (chrome ?? browser).newContext({ viewport: { width: 1440, height: 900 } });
  const vp = await viewer.newPage();
  const seen = [];
  vp.on("request", (r) => seen.push(r.url()));
  await vp.goto(BASE);
  await vp.locator("#films").scrollIntoViewIfNeeded();
  await vp.waitForTimeout(2500);
  const videoUrl = (u) => /\/video\/upload\//.test(u) && /\.(m3u8|mp4|mp4dv|ts|m4s|webm)(\?|$)/.test(u);
  check(seen.filter(videoUrl).length === 0, `no video, manifest or segment requested before Play (${seen.filter(videoUrl).length})`);
  const posterSrc = await vp.locator('[data-film-poster]:not([aria-hidden="true"]) img').first().getAttribute("src");
  check(/res\.cloudinary\.com\/.+\/video\/upload\/so_[\d.]+\/f_auto,q_auto[^/]*,c_limit,w_\d+\//.test(posterSrc ?? ""), "poster is an optimised frame (f_auto, q_auto, width limit)");
  const posterRes = await fetch(posterSrc, { headers: { accept: "image/avif,image/webp,*/*" } });
  const posterKB = Math.round((await posterRes.arrayBuffer()).byteLength / 1024);
  check(posterRes.ok && posterKB < 400, `poster delivered as ${posterRes.headers.get("content-type")}, ${posterKB} KB`);
  const beforePlay = seen.length;
  await vp.locator("[data-film-stage]").click();
  const player = vp.locator("[data-film-player]");
  await player.waitFor();
  await vp.waitForFunction(() => (document.querySelector("[data-film-player] video")?.currentTime ?? 0) > 0.6, null, { timeout: 60000 });
  const played = seen.slice(beforePlay);
  // A short film (under 40 MB) plays the full-resolution H.264 MP4 directly: sharp from the first frame.
  check(played.some((u) => /vc_h264.*\.mp4/.test(u)) && !played.some((u) => u.includes(".m3u8")), "a short film plays the full-quality MP4 directly");
  const firstWidth = await player.locator("video").evaluate((el) => el.videoWidth);
  check(firstWidth === film.source.width, `full resolution from the start (${firstWidth} px)`);
  const track = await player.locator("video track").getAttribute("src");
  check(track?.includes(".vtt"), "captions track attached");
  await vp.keyboard.press("Escape");
  await player.waitFor({ state: "detached" });
  const afterClose = seen.length;
  await vp.waitForTimeout(2500);
  check(seen.slice(afterClose).filter(videoUrl).length === 0, "closing stops all video downloads");

  // Without the MP4, adaptive streaming takes over, starting at a rendition sized to the player.
  await vp.route(/vc_h264.*\.mp4/, (r) => r.abort());
  const hlsSeen = seen.length;
  await vp.locator("[data-film-stage]").click();
  await vp.waitForFunction(() => (document.querySelector("[data-film-player] video")?.currentTime ?? 0) > 0.6, null, { timeout: 60000 });
  const streamed = seen.slice(hlsSeen);
  const segments = streamed.filter((u) => /\/sp_auto\/pg_\d+\//.test(u) && !/\.m3u8(\?|$)/.test(u));
  log(`  (first segment: ${segments[0]?.split("/upload/")[1]?.replace(/\/v\d+\/.*?(\.\w+)$/, "/…$1") ?? "none"}; ${segments.length} segment requests)`);
  check(streamed.some((u) => u.includes(".m3u8")) && segments.length > 0, "falls back to adaptive streaming (HLS) when the MP4 fails");
  await vp.keyboard.press("Escape");
  await vp.unroute(/vc_h264.*\.mp4/);
  await viewer.close();

  log("\n■ video: refused uploads");
  const vsign = await (await page.request.post(`${BASE}/api/upload/sign`, { data: { kind: "video" } })).json();
  check(vsign.fields.folder === `${TEST_FOLDER}/videos` && vsign.fields.allowed_formats && !("api_secret" in vsign.fields), "signature limited to the videos folder and video formats, no secret sent");
  const txt = new FormData();
  for (const [k, v] of Object.entries(vsign.fields)) txt.append(k, String(v));
  txt.append("file", new Blob(["not a video"], { type: "text/plain" }), "x.txt");
  const txtRes = await fetch(vsign.url, { method: "POST", body: txt });
  check(txtRes.status >= 400, `Cloudinary refuses a non-video on a video signature (${txtRes.status})`);
  const moveVideo = new FormData();
  for (const [k, v] of Object.entries(vsign.fields)) moveVideo.append(k, k === "folder" ? `${BASE_FOLDER}/elsewhere` : String(v));
  moveVideo.append("file", new Blob([readFileSync(fixture("videos/square.webm"))], { type: "video/webm" }), "x.webm");
  const movedVideo = await fetch(vsign.url, { method: "POST", body: moveVideo });
  check(movedVideo.status === 401 || movedVideo.status === 400, `a video signature cannot be reused for another folder (${movedVideo.status})`);

  log("\n■ video: custom poster, then back to an automatic frame");
  await page.goto(filmEdit);
  await page.waitForFunction(() => document.querySelector('input[name="title"]')?.value === "Cloudinary Film Check");
  await page.setInputFiles('input[type="file"][accept^="image/"]', fixture("1611269154421-4e27233ac5c7.jpg"));
  await page.getByRole("button", { name: "Update" }).waitFor();
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Update" && !b.disabled), null, { timeout: 60000 });
  await page.waitForFunction(() => document.querySelector('[aria-label="Poster"] [aria-pressed="true"]')?.textContent?.includes("custom"), null, { timeout: 60000 });
  await page.getByRole("button", { name: "Update" }).click();
  await page.getByText("Published.", { exact: true }).waitFor({ timeout: 60000 });
  film = await videos.findOne({ _id: film._id });
  const customPoster = film.poster?.publicId;
  check(customPoster?.startsWith(`${TEST_FOLDER}/video-posters/`), "custom poster stored in the posters folder");
  await page.getByRole("button", { name: "Automatic frame" }).click();
  await page.getByRole("button", { name: "Update" }).click();
  await page.getByText("Published.", { exact: true }).waitFor({ timeout: 60000 });
  await new Promise((r) => setTimeout(r, 1500));
  check(!(await exists(customPoster)), "the replaced custom poster was removed from Cloudinary");

  log("\n■ video: replace the film (the old one stays online until the new one is ready)");
  await page.getByRole("button", { name: "Replace video" }).click();
  await page.setInputFiles("[data-video-input]", fixture("videos/landscape.webm"));
  await page.getByText("Ready to publish.").or(page.getByText(/Processing video|Generating thumbnail/)).first().waitFor({ timeout: 300_000 });
  await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => b.textContent.trim() === "Update" && !b.disabled), null, { timeout: 300_000 });
  await page.getByRole("button", { name: "Update" }).click();
  await page.getByText(/^(Published\.|Saved\. The new video is processing)/).first().waitFor({ timeout: 60000 });
  const end = Date.now() + 300_000;
  do {
    film = await videos.findOne({ _id: film._id });
    if (!film.pending && film.source.publicId !== filmAssets.video) break;
    await page.reload();
    await new Promise((r) => setTimeout(r, 4000));
  } while (Date.now() < end);
  check(film.source.publicId !== filmAssets.video && film.source.width === 640 && !film.pending, "the new film replaced the old one");
  await new Promise((r) => setTimeout(r, 1500));
  check(!(await exists(filmAssets.video, "video")), "the old film was removed from Cloudinary after the swap");

  log("\n■ video: deletion");
  const finalVideo = film.source.publicId;
  await page.goto(filmEdit);
  await page.getByRole("button", { name: "Delete video" }).click();
  await page.waitForURL(`${BASE}/admin/videos`, { timeout: 60000 });
  await new Promise((r) => setTimeout(r, 2000));
  check(!(await exists(finalVideo, "video")), "deleting the film removed the video from Cloudinary");
  check(!(await exists(filmAssets.captions, "raw")), "and its captions");
  check((await videos.countDocuments({ _id: film._id })) === 0, "and the record");

  writeFileSync(path.join(ROOT, "tests/cloudinary/last-run.json"), JSON.stringify({ at: new Date().toISOString(), folder: TEST_FOLDER, checks }, null, 2));
  if (failures) log(serverLog.split("\n").filter((l) => /error/i.test(l)).slice(-15).join("\n"));
} catch (err) {
  failures++;
  console.error(err);
} finally {
  await browser?.close().catch(() => {});
  await chrome?.close().catch(() => {});
  rmSync(TMP, { recursive: true, force: true });
  killTree(server);
  await mongoose.disconnect().catch(() => {});
  await mongo.stop();
  if (readFileSync(TSCONFIG, "utf8") !== tsconfigBefore) writeFileSync(TSCONFIG, tsconfigBefore);
  const removed = await deleteTestAssets().catch(() => -1);
  for (const f of ["images", "videos", "video-posters", "video-captions"]) await cloudinary.api.delete_folder(`${TEST_FOLDER}/${f}`).catch(() => {});
  await cloudinary.api.delete_folder(TEST_FOLDER).catch(() => {});
  let left = 0;
  for (const t of RESOURCE_TYPES) left += (await listTestAssets(t).catch(() => [])).length;
  log(`\nCleanup: ${removed} asset(s) removed from ${TEST_FOLDER}/; ${left} left.`);
}

log(failures ? `\n${failures} check(s) failed.` : "\nAll Cloudinary checks passed.");
process.exit(failures ? 1 : 0);
