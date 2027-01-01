import { copyFileSync, mkdirSync } from "node:fs";
import path from "node:path";
import mongoose from "mongoose";
import { assert, db, equal, login, open, republish, shot } from "./helpers.mjs";

/**
 * Image loading across the site: placeholder, delayed spinner, fade-in, failure
 * and retry, cached images, reduced motion, and a gallery of 40 photographs.
 */

const IMAGE_RE = /\/_next\/image\?/;
const delay = (ms) => new Promise((r) => setTimeout(r, ms));

/** Every veil on the page with its state, and every spinner's opacity. */
const veils = (page) =>
  page.evaluate(() =>
    [...document.querySelectorAll("[data-image-state]")].map((v) => ({
      state: v.getAttribute("data-image-state"),
      spinner: v.querySelector(".img-spinner") ? Number(getComputedStyle(v.querySelector(".img-spinner")).opacity) : null,
    })),
  );

async function firstProjectHref(ctx, page) {
  await page.goto(`${ctx.BASE}/projects`);
  return page.locator('section[aria-label="Projects"] a[href^="/projects/"]').first().getAttribute("href");
}

/** Layout shifts recorded since the page started (buffered). */
const shifts = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        let total = 0;
        new PerformanceObserver((list) => {
          for (const e of list.getEntries()) if (!e.hadRecentInput) total += e.value;
        }).observe({ type: "layout-shift", buffered: true });
        setTimeout(() => resolve(total), 300);
      }),
  );

export const tests = [
  [
    "slow images: soft placeholder at once, spinner only after a pause, fade-in, no layout shift",
    async (ctx) => {
      const { page, close, errors } = await open(ctx, { width: 390, height: 844, mobile: true });
      const href = await firstProjectHref(ctx, page);
      // Every optimised image now takes 2.5 s.
      await page.route(IMAGE_RE, async (route) => {
        await delay(2500);
        await route.continue().catch(() => {});
      });
      await page.goto(`${ctx.BASE}${href}`, { waitUntil: "domcontentloaded" });
      const gallery = page.locator('button[aria-label^="View image"]').first();
      await gallery.scrollIntoViewIfNeeded();
      await page.waitForSelector('[data-image-state="loading"]');
      const early = await veils(page);
      assert(early.some((v) => v.state === "loading"), "a slow image shows the placeholder");
      assert(
        early.filter((v) => v.spinner !== null).every((v) => v.spinner < 0.5),
        `no spinner in the first moments (${JSON.stringify(early.map((v) => v.spinner))})`,
      );
      await page.waitForTimeout(900);
      const later = await veils(page);
      assert(
        later.some((v) => v.state === "loading" && v.spinner !== null && v.spinner > 0.9),
        "after a pause, a slow image near the viewport shows a spinner",
      );
      // Images far below the viewport don't draw one.
      const farSpinners = await page.evaluate(
        () =>
          [...document.querySelectorAll("[data-image-state='loading']")].filter(
            (v) => v.getBoundingClientRect().top > window.innerHeight + 400 && v.querySelector(".img-spinner"),
          ).length,
      );
      equal(farSpinners, 0, "spinners far outside the viewport");
      await shot(ctx, page, "image-loading-390");

      await page.waitForFunction(
        () => {
          const v = [...document.querySelectorAll("[data-image-state]")].filter((el) => el.getBoundingClientRect().top < window.innerHeight);
          return v.every((el) => el.getAttribute("data-image-state") !== "loading");
        },
        null,
        { timeout: 20000 },
      );
      // The veil fades out over ~0.4 s, then is removed.
      const fading = await page.evaluate(() => {
        const v = document.querySelector("[data-image-state='loaded']");
        return v ? getComputedStyle(v).transitionDuration : null;
      });
      if (fading) assert(/0\.42s|420ms/.test(fading), `fade duration ${fading}`);
      await page.waitForTimeout(700);
      const cls = await shifts(page);
      assert(cls < 0.01, `layout shift while images loaded: ${cls}`);
      await page.unroute(IMAGE_RE);
      equal(errors.length, 0, `console errors: ${errors.join(" | ")}`);
      await close();
    },
  ],
  [
    "cached images appear instantly: no placeholder, no spinner, no fade",
    async (ctx) => {
      const { page, close } = await open(ctx, { width: 1440, height: 900 });
      const href = await firstProjectHref(ctx, page);
      await page.goto(`${ctx.BASE}${href}`);
      await page.locator('button[aria-label^="View image"]').first().scrollIntoViewIfNeeded();
      await page.waitForLoadState("networkidle");
      await page.waitForTimeout(800);
      await page.reload();
      await page.locator('button[aria-label^="View image"]').first().scrollIntoViewIfNeeded();
      await page.waitForTimeout(200);
      const states = await veils(page);
      const nearLoading = await page.evaluate(
        () =>
          [...document.querySelectorAll("[data-image-state='loading']")].filter((v) => {
            const r = v.getBoundingClientRect();
            return r.bottom > 0 && r.top < window.innerHeight;
          }).length,
      );
      equal(nearLoading, 0, `images on screen still loading after reload (${JSON.stringify(states)})`);
      await close();
    },
  ],
  [
    "a failed image: quiet fallback with Retry (no broken-image icon), retry works and does not navigate",
    async (ctx) => {
      const { page, close } = await open(ctx, { width: 1440, height: 900 });
      await page.goto(`${ctx.BASE}/projects`);
      const cards = page.locator('section[aria-label="Projects"] a[href^="/projects/"]');
      // The first card is the page's preloaded (LCP) image, the second an ordinary lazy one.
      const targets = [];
      for (const i of [0, 1]) {
        const src = await cards.nth(i).locator("img").first().getAttribute("src");
        targets.push(new URL(src, ctx.BASE).searchParams.get("url") ?? "");
      }
      assert(targets.every(Boolean) && targets[0] !== targets[1], "the card images go through the image optimiser");
      let failing = true;
      const attempts = new Map();
      await page.route(IMAGE_RE, (route) => {
        const url = new URL(route.request().url()).searchParams.get("url") ?? "";
        if (!targets.includes(url)) return route.continue();
        attempts.set(url, (attempts.get(url) ?? 0) + 1);
        return failing ? route.fulfill({ status: 502, body: "" }) : route.continue();
      });
      await page.goto(`${ctx.BASE}/projects`, { waitUntil: "domcontentloaded" });
      for (const i of [0, 1]) {
        const card = cards.nth(i);
        const veil = card.locator('[data-image-state="error"]');
        await veil.waitFor({ timeout: 15000 });
        assert((attempts.get(targets[i]) ?? 0) >= 2, `card ${i + 1}: retried once automatically before giving up (${attempts.get(targets[i])})`);
        const text = await veil.textContent();
        assert(/Image unavailable/.test(text) && /Retry/.test(text), "fallback text");
        // The fallback covers the frame entirely, so the browser's broken-image icon is never seen.
        const covered = await card.evaluate((a) => {
          const img = a.querySelector("img").getBoundingClientRect();
          const v = a.querySelector("[data-image-state]").getBoundingClientRect();
          return v.left <= img.left + 1 && v.top <= img.top + 1 && v.right >= img.right - 1 && v.bottom >= img.bottom - 1;
        });
        assert(covered, `card ${i + 1}: the fallback covers the broken image`);
      }
      await shot(ctx, page, "image-error");

      failing = false;
      const before = page.url();
      for (const i of [0, 1]) {
        const card = cards.nth(i);
        await card.locator('[data-image-state="error"]').getByText("Retry").click();
        await card.locator('[data-image-state="error"]').waitFor({ state: "detached", timeout: 15000 });
        await page.waitForFunction((el) => el.complete && el.naturalWidth > 0, await card.locator("img").first().elementHandle(), { timeout: 15000 });
      }
      equal(page.url(), before, "Retry does not follow the card's link");
      await page.unroute(IMAGE_RE);
      await close();
    },
  ],
  [
    "reduced motion: the spinner stays still",
    async (ctx) => {
      const { page, close } = await open(ctx, { width: 390, height: 844, mobile: true, reducedMotion: "reduce" });
      const href = await firstProjectHref(ctx, page);
      await page.route(IMAGE_RE, async (route) => {
        await delay(2500);
        await route.continue().catch(() => {});
      });
      await page.goto(`${ctx.BASE}${href}`, { waitUntil: "domcontentloaded" });
      await page.locator('button[aria-label^="View image"]').first().scrollIntoViewIfNeeded();
      await page.waitForSelector(".img-spinner");
      await page.waitForTimeout(800);
      const anim = await page.locator(".img-spinner").first().evaluate((s) => getComputedStyle(s).animationName);
      assert(!/ring-spin/.test(anim), `no rotation under reduced motion (${anim})`);
      await page.unroute(IMAGE_RE);
      await close();
    },
  ],
  [
    "a 40-image project on a phone: lazy gallery, viewer loads only the current image and its neighbours",
    async (ctx) => {
      // Forty distinct copies of a fixture (removed with the run's other uploads).
      const dir = path.join(process.cwd(), "public/uploads/e2e-many");
      mkdirSync(dir, { recursive: true });
      const fixture = path.join(process.cwd(), "tests/e2e/fixtures/1497366216548-37526070297c.jpg");
      for (let i = 1; i <= 40; i++) copyFileSync(fixture, path.join(dir, `${i}.jpg`));

      const d = await db(ctx);
      const base = await d.collection("projects").findOne({ status: "published" });
      const slug = "e2e-forty-images";
      await d.collection("projects").deleteOne({ slug });
      await d.collection("projects").insertOne({
        ...base,
        _id: new mongoose.Types.ObjectId(),
        title: "E2E Forty Images",
        slug,
        isDemo: false,
        demoKey: undefined,
        order: 99,
        images: Array.from({ length: 40 }, (_, i) => ({
          _id: new mongoose.Types.ObjectId(),
          key: `many-${i + 1}`,
          url: `/uploads/e2e-many/${i + 1}.jpg`,
          width: base.images[0].width,
          height: base.images[0].height,
          alt: `Photograph ${i + 1}`,
          layout: i % 3 === 0 ? "full" : "half",
          label: "",
        })),
        coverKey: "many-1",
      });
      const { page, close, errors } = await open(ctx, { width: 390, height: 844, mobile: true });
      await login(ctx, page);
      await republish(ctx, page);

      const requested = new Set();
      page.on("request", (r) => {
        const u = r.url();
        if (!IMAGE_RE.test(u)) return;
        const m = decodeURIComponent(new URL(u).searchParams.get("url") ?? "").match(/e2e-many\/(\d+)\.jpg/);
        if (m) requested.add(Number(m[1]));
      });
      await page.goto(`${ctx.BASE}/projects/${slug}`);
      await page.waitForLoadState("networkidle");
      const initial = [...requested];
      // Chrome fetches lazy images a screen or two ahead; the rest of the gallery waits.
      assert(initial.length < 20 && initial.every((n) => n < 25), `the gallery loads lazily: requested on arrival ${JSON.stringify(initial.sort((a, b) => a - b))}`);

      // Open the 20th image directly.
      requested.clear();
      const frame = page.locator('button[aria-label^="View image 20 of 40"]');
      await frame.evaluate((b) => b.click());
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await page.waitForTimeout(1200);
      const opened = [...requested].sort((a, b) => a - b);
      assert(
        opened.every((n) => n >= 19 && n <= 21),
        `the viewer requested only the current image and its neighbours, got ${JSON.stringify(opened)}`,
      );

      // Step through ten images quickly: each step stays responsive.
      const timings = [];
      for (let i = 0; i < 10; i++) {
        const t = Date.now();
        await page.keyboard.press("ArrowRight");
        await dialog.getByText(`${String(21 + i).padStart(2, "0")} / 40`).waitFor({ timeout: 3000 });
        timings.push(Date.now() - t);
      }
      const slowest = Math.max(...timings);
      assert(slowest < 600, `each step through the viewer is quick (slowest ${slowest} ms)`);
      // Images leaving the screen unmount when their crossfade ends.
      await page.waitForTimeout(1200);
      const mounted = await dialog.locator("img").count();
      assert(mounted <= 4, `only a handful of images are mounted in the viewer (${mounted})`);
      equal(errors.length, 0, `console errors: ${errors.join(" | ")}`);
      await d.collection("projects").deleteOne({ slug });
      await republish(ctx, page);
      await close();
    },
  ],
];
