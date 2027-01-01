/**
 * Films ("Spaces in Motion"): the public showcase and player, and video
 * management in the admin. Uses the throwaway e2e database and small WebM
 * fixtures (tests/e2e/fixtures/videos) served from public/uploads; never Cloudinary.
 */
import path from "node:path";
import mongoose from "mongoose";
import { assert, db, equal, login, noHorizontalOverflow, open, republish, shot, swipe } from "./helpers.mjs";

const FIX = path.resolve("tests/e2e/fixtures");
const VIDEO_RE = /\.(webm|mp4|mp4dv|mov|m4v|m3u8|ts|m4s)(\?|$)/i;
const POSTERS = ["1600585154084-4e5fe7c39198.jpg", "1600607686527-6fb886090705.jpg", "1497366216548-37526070297c.jpg"];

const FILMS = {
  landscape: { file: "landscape.webm", width: 640, height: 360, duration: 4 },
  portrait: { file: "portrait.webm", width: 360, height: 640, duration: 3 },
  square: { file: "square.webm", width: 480, height: 480, duration: 3 },
};

function filmDoc(title, kind, order, extra = {}) {
  const f = FILMS[kind];
  return {
    title,
    description: "",
    location: "Concept study",
    year: "2026",
    category: "interior-walkthrough",
    project: null,
    source: {
      provider: "local",
      publicId: "",
      assetId: "",
      version: 0,
      url: `/uploads/e2e-fixtures/videos/${f.file}`,
      width: f.width,
      height: f.height,
      duration: f.duration,
      bytes: 250000,
      format: "webm",
      hls: false,
      processing: "ready",
      error: "",
      checkedAt: null,
    },
    pending: null,
    poster: { url: `/uploads/e2e-fixtures/${POSTERS[order % POSTERS.length]}`, width: 720, height: 480 },
    posterTime: null,
    posterFocal: { x: 50, y: 50 },
    captions: null,
    status: "published",
    showOnHomepage: true,
    order,
    createdAt: new Date(),
    updatedAt: new Date(),
    ...extra,
  };
}

async function setFilms(ctx, page, docs) {
  const d = await db(ctx);
  await d.collection("videos").deleteMany({ title: { $regex: /^E2E / } });
  if (docs.length) await d.collection("videos").insertMany(docs);
  await republish(ctx, page);
}

/** Every request a page makes, to prove what is (not) downloaded. */
function record(page) {
  const urls = [];
  page.on("request", (r) => urls.push(r.url()));
  return urls;
}

async function scrollThrough(page) {
  const h = await page.evaluate(() => document.documentElement.scrollHeight);
  for (let y = 0; y < h; y += 500) {
    await page.evaluate((v) => window.scrollTo(0, v), y);
    await page.waitForTimeout(80);
  }
}

export const tests = [
  [
    "no published films: the homepage has no film section at all",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await login(ctx, page);
      await setFilms(ctx, page, [filmDoc("E2E Draft", "landscape", 0, { status: "draft" })]);
      await page.goto(ctx.BASE);
      equal(await page.locator("#films").count(), 0, "film section");
      equal(await page.getByText("Spaces in Motion").count(), 0, "heading");
      // About sits directly above the project section, nothing in between.
      const prev = await page.evaluate(() => document.querySelector("#work")?.previousElementSibling?.getAttribute("aria-labelledby"));
      equal(prev, "about", "section before the work");
      equal(errors.length, 0, errors.join("\n"));
      await close();
    },
  ],
  [
    "one film: a single poster, no count, arrows or index; nothing downloaded but the poster",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await login(ctx, page);
      await setFilms(ctx, page, [filmDoc("E2E Meadows Retreat", "landscape", 0)]);
      const visitor = await open(ctx);
      const urls = record(visitor.page);
      await visitor.page.goto(ctx.BASE);
      await scrollThrough(visitor.page);
      await visitor.page.locator("#films").scrollIntoViewIfNeeded();
      await visitor.page.waitForTimeout(800);
      await visitor.page.getByRole("heading", { name: "Spaces in Motion." }).waitFor();
      equal(await visitor.page.locator("#films ol").count(), 0, "no index for one film");
      equal(await visitor.page.getByRole("button", { name: "Next film" }).count(), 0, "no arrows");
      equal(await visitor.page.locator("#films").getByText("/ 01").count(), 0, "no count");
      equal(urls.filter((u) => VIDEO_RE.test(u)).length, 0, `video requests before play: ${urls.filter((u) => VIDEO_RE.test(u))}`);
      assert(await visitor.page.locator("[data-film-stage] img").count() === 1, "one poster");
      equal(visitor.errors.length, 0, visitor.errors.join("\n"));
      await visitor.close();
      equal(errors.length, 0, errors.join("\n"));
      await close();
    },
  ],
  [
    "several films: admin order, the index selects, posters never download video",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      await setFilms(ctx, page, [
        filmDoc("E2E Courtyard Walkthrough", "landscape", 0),
        filmDoc("E2E Vertical Stair", "portrait", 1, { category: "architectural-animation" }),
        filmDoc("E2E Square Study", "square", 2, { category: "concept-film" }),
        filmDoc("E2E Hidden From Home", "landscape", 3, { showOnHomepage: false }),
        filmDoc("E2E Still Processing", "landscape", 4),
      ]);
      // A published film still processing is not public.
      const d = await db(ctx);
      await d.collection("videos").updateOne({ title: "E2E Still Processing" }, { $set: { "source.processing": "processing" } });
      await republish(ctx, page);

      for (const vp of [
        { width: 1440, height: 900, name: "desktop-1440" },
        { width: 390, height: 844, mobile: true, name: "phone-390" },
      ]) {
        const v = await open(ctx, vp);
        const urls = record(v.page);
        await v.page.goto(ctx.BASE);
        await scrollThrough(v.page);
        const rows = await v.page.locator("#films ol li").allTextContents();
        equal(rows.length, 3, "three public films");
        assert(rows[0].includes("Courtyard") && rows[1].includes("Vertical") && rows[2].includes("Square"), `order: ${rows}`);
        assert(!rows.join().includes("Hidden") && !rows.join().includes("Processing"), "hidden and processing films are not listed");
        await v.page.locator("#films").getByText("01 / 03").first().waitFor();
        await v.page.locator("#films ol li").nth(1).getByRole("button").click();
        await v.page.locator("#films h3").filter({ hasText: "E2E Vertical Stair" }).waitFor();
        await v.page.locator("[data-film-stage]").scrollIntoViewIfNeeded();
        await v.page.waitForTimeout(900);
        assert(await noHorizontalOverflow(v.page), "no horizontal overflow");
        // At most the selected poster and its neighbours are fetched; never a video.
        equal(urls.filter((u) => VIDEO_RE.test(u)).length, 0, "no video requests");
        await shot(ctx, v.page, `films-${vp.name}`);
        await v.page.locator("#films").screenshot({ path: path.join(ctx.out, `films-section-${vp.name}.png`) }).catch(() => {});
        // Titles are never clipped.
        const clipped = await v.page.evaluate(() =>
          [...document.querySelectorAll("#films h3, #films ol li button > span:nth-child(2)")].some((el) => el.scrollWidth > el.clientWidth + 1),
        );
        assert(!clipped, "titles fit");
        equal(v.errors.length, 0, v.errors.join("\n"));
        await v.close();
      }
      await close();
    },
  ],
  [
    "the film section fits every width from 320 to 1920: no overflow, no clipped titles, large tap targets on phones",
    async (ctx) => {
      for (const [width, height] of [
        [320, 640],
        [375, 667],
        [390, 844],
        [430, 932],
        [768, 1024],
        [1366, 768],
        [1440, 900],
        [1920, 1080],
      ]) {
        const phone = width < 768;
        const v = await open(ctx, { width, height, mobile: phone });
        await v.page.goto(ctx.BASE);
        const section = v.page.locator("#films");
        await section.scrollIntoViewIfNeeded();
        await v.page.waitForTimeout(500);
        assert(await noHorizontalOverflow(v.page), `${width}: no horizontal overflow`);
        const report = await v.page.evaluate((phone) => {
          const s = document.querySelector("#films");
          const sr = s.getBoundingClientRect();
          const outside = [...s.querySelectorAll("*")].filter((el) => {
            const r = el.getBoundingClientRect();
            return r.width > 0 && (r.left < -1 || r.right > window.innerWidth + 1);
          }).length;
          const clipped = [...s.querySelectorAll("h2, h3, ol li button > span")].filter((el) => el.scrollWidth > el.clientWidth + 1).length;
          const targets = [...s.querySelectorAll("button, a")].filter((el) => el.offsetParent !== null);
          const small = phone ? targets.filter((el) => el.getBoundingClientRect().height < 44 && !el.closest("ol")).map((el) => el.textContent.trim().slice(0, 20) || el.getAttribute("aria-label")) : [];
          const listRows = phone ? [...s.querySelectorAll("ol li button")].filter((el) => el.getBoundingClientRect().height < 44).length : 0;
          const stage = s.querySelector("[data-film-stage]").getBoundingClientRect();
          return { outside, clipped, small, listRows, stageRatio: stage.width / stage.height, sectionWidth: sr.width };
        }, phone);
        equal(report.outside, 0, `${width}: elements outside the screen`);
        equal(report.clipped, 0, `${width}: clipped titles`);
        equal(report.small.length, 0, `${width}: tap targets under 44 px (${report.small.join(", ")})`);
        equal(report.listRows, 0, `${width}: film list rows under 44 px`);
        // The frame is reserved before the poster loads: 16:9 from tablets up, 4:3 for a landscape film on phones.
        const expected = phone ? 4 / 3 : 16 / 9;
        assert(Math.abs(report.stageRatio - expected) < 0.02, `${width}: stage ratio ${report.stageRatio.toFixed(3)} (expected ${expected.toFixed(3)})`);
        equal(v.errors.length, 0, v.errors.join("\n"));
        await v.close();
      }
    },
  ],
  [
    "phones: a sideways swipe changes film, a tap plays, vertical scrolling still works",
    async (ctx) => {
      const v = await open(ctx, { width: 390, height: 844, mobile: true });
      await v.page.goto(ctx.BASE);
      const stage = v.page.locator("[data-film-stage]");
      await stage.scrollIntoViewIfNeeded();
      await v.page.waitForTimeout(600);
      const box = await stage.boundingBox();
      await swipe(v.page, { x: box.x + box.width * 0.8, y: box.y + box.height / 2, dx: -200 });
      await v.page.locator("#films h3").filter({ hasText: "E2E Vertical Stair" }).waitFor({ timeout: 5000 });
      equal(await v.page.locator("[data-film-player]").count(), 0, "a swipe does not open the player");
      // Portrait films get a taller frame; the poster fills it (the player shows the whole film).
      const ratio = await stage.evaluate((el) => el.getBoundingClientRect().width / el.getBoundingClientRect().height);
      assert(Math.abs(ratio - 0.8) < 0.02, `portrait frame 4:5, got ${ratio}`);
      const fit = await v.page.locator('[data-film-poster]:not([aria-hidden="true"]) img').evaluate((el) => getComputedStyle(el).objectFit);
      equal(fit, "cover", "poster fills the frame, no bars");
      // A vertical drag on the poster scrolls the page.
      const before = await v.page.evaluate(() => window.scrollY);
      await swipe(v.page, { x: box.x + box.width / 2, y: box.y + box.height * 0.7, dx: 0, dy: -250 });
      await v.page.waitForTimeout(400);
      assert((await v.page.evaluate(() => window.scrollY)) > before + 50, "vertical scroll");
      await v.close();
    },
  ],
  [
    "the player opens, plays one film, and closes cleanly (pause, release, scroll and focus restored)",
    async (ctx) => {
      const v = await open(ctx);
      const urls = record(v.page);
      await v.page.goto(ctx.BASE);
      await v.page.locator("#films").scrollIntoViewIfNeeded();
      await v.page.waitForTimeout(500);
      const y = await v.page.evaluate(() => window.scrollY);
      const play = v.page.getByRole("button", { name: "Play film", exact: true });
      await play.click();
      const player = v.page.locator("[data-film-player]");
      await player.waitFor();
      await v.page.waitForFunction(() => {
        const el = document.querySelector("[data-film-player] video");
        return el && el.currentTime > 0.3 && !el.paused;
      }, null, { timeout: 15000 });
      assert(urls.some((u) => /landscape\.webm/.test(u)), "the film is requested only now");
      equal(await v.page.locator("video").count(), 1, "one video element");
      await shot(ctx, v.page, "film-player-desktop-1440");
      await v.page.keyboard.press("Escape");
      await player.waitFor({ state: "detached" });
      equal(await v.page.locator("video").count(), 0, "player removed");
      equal(await v.page.evaluate(() => window.scrollY), y, "scroll restored");
      equal(await v.page.evaluate(() => document.activeElement?.textContent?.trim()), "Play film", "focus returned");
      const after = urls.length;
      await v.page.waitForTimeout(1200);
      equal(urls.slice(after).filter((u) => VIDEO_RE.test(u)).length, 0, "no media requests after closing");
      equal(v.errors.length, 0, v.errors.join("\n"));
      await v.close();
    },
  ],
  [
    "phone player: controls on the picture, within the screen, large tap targets; hidden tab pauses",
    async (ctx) => {
      const v = await open(ctx, { width: 390, height: 844, mobile: true });
      await v.page.goto(ctx.BASE);
      const stage = v.page.locator("[data-film-stage]");
      await stage.scrollIntoViewIfNeeded();
      await v.page.waitForTimeout(500);
      await stage.tap();
      await v.page.locator("[data-film-player]").waitFor();
      await v.page.waitForFunction(() => !document.querySelector("[data-film-player] video")?.paused, null, { timeout: 15000 });
      const m = await v.page.evaluate(() => {
        const video = document.querySelector("[data-film-player] video").getBoundingClientRect();
        const close = [...document.querySelectorAll("[data-film-player] button")].find((b) => b.textContent.trim() === "Close").getBoundingClientRect();
        return { vw: innerWidth, vh: innerHeight, video: { top: video.top, bottom: video.bottom, w: video.width, h: video.height }, close: { w: close.width, h: close.height } };
      });
      assert(m.video.bottom <= m.vh - 40, `the video (and its controls) end above the bottom bar: ${JSON.stringify(m)}`);
      assert(Math.abs(m.video.w / m.video.h - 16 / 9) < 0.03, "video box keeps the film's proportions");
      assert(m.close.h >= 44, "close is a 44px target");
      assert(await noHorizontalOverflow(v.page), "no overflow");
      await shot(ctx, v.page, "film-player-phone-390");
      await v.page.evaluate(() => {
        Object.defineProperty(document, "hidden", { value: true, configurable: true });
        document.dispatchEvent(new Event("visibilitychange"));
      });
      await v.page.waitForFunction(() => document.querySelector("[data-film-player] video")?.paused === true);
      await v.page.getByRole("button", { name: "Close" }).tap();
      await v.page.locator("[data-film-player]").waitFor({ state: "detached" });
      equal(v.errors.length, 0, v.errors.join("\n"));
      await v.close();
    },
  ],
  [
    "a film that cannot be played shows its poster, a short message, Retry and Close — no endless spinner",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      const d = await db(ctx);
      await d.collection("videos").updateOne({ title: "E2E Courtyard Walkthrough" }, { $set: { "source.url": "/uploads/e2e-fixtures/videos/missing.webm" } });
      await republish(ctx, page);
      const v = await open(ctx);
      await v.page.goto(ctx.BASE);
      await v.page.locator("#films").scrollIntoViewIfNeeded();
      await v.page.getByRole("button", { name: "Play film", exact: true }).click();
      await v.page.getByText("This film could not be played just now.").waitFor({ timeout: 20000 });
      equal(await v.page.locator("[data-film-player] .img-spinner").count(), 0, "spinner stopped");
      assert(await v.page.locator("[data-film-player] img").isVisible(), "poster visible");
      await v.page.getByRole("button", { name: "Retry" }).click();
      await v.page.getByText("This film could not be played just now.").waitFor({ timeout: 20000 });
      await v.page.locator("[data-film-player]").getByRole("button", { name: "Close" }).last().click();
      await v.page.locator("[data-film-player]").waitFor({ state: "detached" });
      // Technical details are never shown to visitors.
      assert(!(await v.page.content()).includes("missing.webm\u003c"), "no technical error text");
      await v.close();
      await d.collection("videos").updateOne({ title: "E2E Courtyard Walkthrough" }, { $set: { "source.url": "/uploads/e2e-fixtures/videos/landscape.webm" } });
      await republish(ctx, page);
      await close();
    },
  ],
  [
    "a related project adds a View project link; a missing or unpublished one simply shows none",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      const d = await db(ctx);
      const project = await d.collection("projects").findOne({ status: "published" });
      await d.collection("videos").updateOne({ title: "E2E Courtyard Walkthrough" }, { $set: { project: project._id } });
      await d.collection("videos").updateOne({ title: "E2E Vertical Stair" }, { $set: { project: new mongoose.Types.ObjectId() } });
      await republish(ctx, page);
      const v = await open(ctx);
      await v.page.goto(ctx.BASE);
      await v.page.locator("#films").scrollIntoViewIfNeeded();
      const link = v.page.locator("#films").getByRole("link", { name: "View project" }).first();
      equal(await link.getAttribute("href"), `/projects/${project.slug}`, "link to the project");
      await v.page.locator("#films ol li").nth(1).getByRole("button").click();
      await v.page.locator("#films h3").filter({ hasText: "E2E Vertical Stair" }).waitFor();
      equal(await v.page.locator("#films").getByRole("link", { name: "View project" }).count(), 0, "no broken link");
      await v.close();
      await close();
    },
  ],
  [
    "admin: upload a video (progress, preview, details, automatic poster), save a draft, then publish",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await login(ctx, page);
      await page.goto(`${ctx.BASE}/admin/videos/new`);
      // Record every status the uploader shows.
      await page.evaluate(() => {
        window.__statuses = [];
        new MutationObserver(() => {
          const s = document.querySelector("[data-upload-status]")?.textContent;
          if (s && window.__statuses.at(-1) !== s) window.__statuses.push(s);
        }).observe(document.body, { subtree: true, childList: true, characterData: true });
      });
      // A slow connection, so the progress is visible.
      await page.route("**/api/upload/local", async (route) => {
        if (route.request().headers()["content-type"]?.startsWith("video/")) await new Promise((r) => setTimeout(r, 700));
        await route.continue();
      });
      await page.setInputFiles("[data-video-input]", path.join(FIX, "videos/landscape.webm"));
      await page.getByText("Ready to publish.").waitFor({ timeout: 30000 });
      const statuses = await page.evaluate(() => window.__statuses);
      assert(statuses.some((s) => s.startsWith("Preparing video")), `preparing: ${statuses}`);
      assert(statuses.some((s) => /^Uploading — \d+%/.test(s)), `uploading: ${statuses}`);
      await page.getByText("640 × 360 · Landscape · 00:04").waitFor();
      equal(await page.inputValue('input[name="title"]'), "landscape", "title from the file name");
      await page.fill('input[name="title"]', "E2E Uploaded Walkthrough");
      await page.selectOption('select[name="category"]', "exterior-walkthrough");
      await page.fill('input[name="location"]', "Concept study");
      // The automatic poster frame is captured and uploaded.
      await page.waitForFunction(() => document.querySelector('[aria-label="Poster"] [aria-pressed="true"]')?.textContent?.startsWith("Frame at"), null, { timeout: 20000 });
      await shot(ctx, page, "admin-video-editor");
      await page.getByRole("button", { name: "Save draft" }).click();
      await page.waitForURL(/\/admin\/videos\/[a-f0-9]{24}\/edit\?created=1/, { timeout: 30000 });
      const d = await db(ctx);
      const saved = await d.collection("videos").findOne({ title: "E2E Uploaded Walkthrough" });
      equal(saved.status, "draft", "saved as draft");
      equal(saved.source.processing, "ready", "processed");
      equal(saved.category, "exterior-walkthrough", "category");
      assert(saved.poster?.url?.startsWith("/uploads/"), "poster stored");
      // Drafts are not public.
      const visitor = await open(ctx);
      await visitor.page.goto(ctx.BASE);
      equal(await visitor.page.locator("#films").getByText("E2E Uploaded Walkthrough").count(), 0, "draft hidden");
      await page.getByRole("button", { name: "Publish" }).click();
      await page.getByText("Published.", { exact: true }).waitFor({ timeout: 30000 });
      await visitor.page.goto(ctx.BASE);
      await visitor.page.locator("#films ol").getByText("E2E Uploaded Walkthrough").waitFor();
      await visitor.close();
      equal(errors.length, 0, errors.join("\n"));
      await close();
    },
  ],
  [
    "admin: a failed upload keeps the form, explains, and Retry finishes it; Cancel stops an upload",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      await page.goto(`${ctx.BASE}/admin/videos/new`);
      await page.fill('input[name="title"]', "E2E Interrupted");
      let fail = true;
      await page.route("**/api/upload/local", (route) =>
        fail && route.request().headers()["content-type"]?.startsWith("video/") ? route.abort("connectionreset") : route.continue(),
      );
      await page.setInputFiles("[data-video-input]", path.join(FIX, "videos/square.webm"));
      await page.getByText("The connection was interrupted.").waitFor({ timeout: 30000 });
      equal(await page.inputValue('input[name="title"]'), "E2E Interrupted", "details kept");
      assert(await page.getByRole("button", { name: "Publish" }).isDisabled() === false, "form still usable");
      fail = false;
      await page.getByRole("button", { name: "Retry" }).click();
      await page.getByText("Ready to publish.").waitFor({ timeout: 30000 });
      // Cancel: a never-ending upload stops cleanly.
      await page.unroute("**/api/upload/local");
      await page.route("**/api/upload/local", async (route) => {
        if (route.request().headers()["content-type"]?.startsWith("video/")) await new Promise((r) => setTimeout(r, 15000));
        await route.continue().catch(() => {});
      });
      await page.getByRole("button", { name: "Choose another file" }).click();
      await page.setInputFiles("[data-video-input]", path.join(FIX, "videos/portrait.webm"));
      await page.getByRole("button", { name: "Cancel upload" }).click();
      await page.waitForFunction(() => !document.querySelector("[data-upload-status]"));
      // A file that is not a video is refused before anything is sent.
      let sent = false;
      page.on("request", (r) => r.url().includes("/api/upload/local") && (sent = true));
      await page.setInputFiles("[data-video-input]", { name: "notes.txt", mimeType: "text/plain", buffer: Buffer.from("not a video") });
      await page.getByText("Choose an MP4, MOV or WebM video.").waitFor();
      assert(!sent, "nothing uploaded");
      await close();
    },
  ],
  [
    "admin list: search, reorder by keyboard drag, unpublish and homepage toggle update the website",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await login(ctx, page);
      await setFilms(ctx, page, [
        filmDoc("E2E First", "landscape", 0),
        filmDoc("E2E Second", "portrait", 1),
        filmDoc("E2E Third", "square", 2),
      ]);
      await page.goto(`${ctx.BASE}/admin/videos`);
      await page.getByText("E2E First").first().waitFor();
      await shot(ctx, page, "admin-videos-list");
      await page.fill('input[aria-label="Search videos"]', "second");
      await page.waitForFunction(() => document.querySelectorAll("[data-video-row]").length === 1);
      await page.fill('input[aria-label="Search videos"]', "");
      // Move "E2E Third" to the top with the keyboard (dnd-kit).
      const rows = page.locator("[data-video-row]");
      const handle = rows.filter({ hasText: "E2E Third" }).getByRole("button", { name: "Drag to reorder" });
      await handle.focus();
      await page.keyboard.press("Space");
      await page.waitForTimeout(200);
      for (let i = 0; i < 2; i++) {
        await page.keyboard.press("ArrowUp");
        await page.waitForTimeout(400);
      }
      await page.keyboard.press("Space");
      await page.getByText("Order saved.").waitFor({ timeout: 15000 });
      const v = await open(ctx);
      await v.page.goto(ctx.BASE);
      const first = await v.page.locator("#films ol li").first().textContent();
      const orderInDb = (await (await db(ctx)).collection("videos").find({}, { projection: { title: 1, order: 1 } }).sort({ order: 1 }).toArray())
        .map((f) => `${f.order}:${f.title}`)
        .join(", ");
      assert(orderInDb.startsWith("0:E2E Third"), `new order saved: ${orderInDb}`);
      assert(first.includes("E2E Third"), `new order on the homepage: ${first}`);
      // Unpublish and take off the homepage.
      await rows.filter({ hasText: "E2E Second" }).getByRole("button", { name: "Unpublish" }).click();
      await page.getByText("Unpublished.").waitFor({ timeout: 15000 });
      await rows.filter({ hasText: "E2E First" }).getByRole("button", { name: "★ Homepage" }).click();
      await page.waitForTimeout(1500);
      await v.page.goto(ctx.BASE);
      equal(await v.page.locator("#films ol").count(), 0, "one film left: no index");
      await v.page.locator("#films h3").filter({ hasText: "E2E Third" }).waitFor();
      await v.close();
      equal(errors.length, 0, errors.join("\n"));
      await close();
    },
  ],
  [
    "admin: replace the poster with a custom image; the website shows the new poster",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      const d = await db(ctx);
      const film = await d.collection("videos").findOne({ title: "E2E Third" });
      await page.goto(`${ctx.BASE}/admin/videos/${film._id}/edit`);
      await page.waitForFunction(() => document.querySelector('input[name="title"]')?.value === "E2E Third");
      const previewBefore = await page.locator('figure img').first().getAttribute("src");
      await page.setInputFiles('input[type="file"][accept^="image/"]', path.join(FIX, "1611269154421-4e27233ac5c7.jpg"));
      // Saving waits for the poster upload.
      await page.waitForFunction(() => [...document.querySelectorAll("button")].some((b) => /^(Update|Publish)$/.test(b.textContent.trim()) && b.disabled));
      await page.waitForFunction((was) => document.querySelector("figure img")?.getAttribute("src") !== was, previewBefore, { timeout: 20000 });
      await page.getByRole("button", { name: "Update" }).click();
      await page.getByText("Published.", { exact: true }).waitFor({ timeout: 30000 });
      const saved = await d.collection("videos").findOne({ _id: film._id });
      assert(saved.poster.url !== film.poster.url && saved.poster.url.startsWith("/uploads/"), `poster replaced (${film.poster.url} → ${saved.poster?.url})`);
      const v = await open(ctx);
      await v.page.goto(ctx.BASE);
      await v.page.locator("[data-film-stage]").scrollIntoViewIfNeeded();
      const src = await v.page.locator('[data-film-poster]:not([aria-hidden="true"]) img').getAttribute("src");
      assert(decodeURIComponent(src).includes(saved.poster.url), `new poster on the site: ${src}`);
      await v.close();
      await close();
    },
  ],
  [
    "video uploads refuse visitors who are not signed in",
    async (ctx) => {
      const { page, close } = await open(ctx);
      const sign = await page.request.post(`${ctx.BASE}/api/upload/sign`, { data: { kind: "video" } });
      equal(sign.status(), 401, "no signature for visitors");
      const raw = await page.request.post(`${ctx.BASE}/api/upload/local`, { headers: { "content-type": "video/webm" }, data: Buffer.from("x") });
      equal(raw.status(), 401, "no upload for visitors");
      await page.goto(`${ctx.BASE}/admin/videos`);
      equal(new URL(page.url()).pathname, "/admin/login", "admin page redirects");
      await close();
    },
  ],
];
