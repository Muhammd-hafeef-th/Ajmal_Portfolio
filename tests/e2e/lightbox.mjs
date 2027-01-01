import { assert, equal, open, shot, swipe } from "./helpers.mjs";

export const tests = [
  [
    "phone viewer: swipe, counter, zoom, close within reach, scroll position restored",
    async (ctx) => {
      const { page, close, errors } = await open(ctx, { width: 390, height: 844, mobile: true });
      await page.goto(`${ctx.BASE}/projects`);
      const href = await page.locator('section[aria-label="Projects"] a[href^="/projects/"]').first().getAttribute("href");
      await page.goto(`${ctx.BASE}${href}`);
      const frames = page.locator('button[aria-label^="View image"]');
      const total = await frames.count();
      assert(total >= 2, "project has several images");
      await frames.nth(1).scrollIntoViewIfNeeded();
      const scrollBefore = await page.evaluate(() => window.scrollY);
      await frames.nth(1).evaluate((b) => b.click()); // no extra scrolling by the test runner
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await page.waitForTimeout(400);
      const pad = (n) => String(n).padStart(2, "0");
      assert((await dialog.textContent()).includes(`${pad(2)} / ${pad(total)}`), "counter shows 02");
      await shot(ctx, page, "lightbox-390");

      const closeBtn = dialog.getByRole("button", { name: "Close" });
      const cb = await closeBtn.boundingBox();
      assert(cb.y > 844 / 2, "Close is in the lower half of the screen, within thumb reach");
      assert(cb.height >= 44, "Close touch target");

      const stage = await dialog.locator("img").first().boundingBox();
      await swipe(page, { x: 300, y: stage.y + stage.height / 2, dx: -220 });
      await page.waitForTimeout(500);
      assert((await dialog.textContent()).includes(`${pad(3 > total ? 1 : 3)} / ${pad(total)}`), "swipe moves to the next image");

      await dialog.getByRole("button", { name: "Zoom" }).click();
      await page.waitForTimeout(500);
      const scale = await dialog.locator("img.object-contain").first().evaluate((img) => getComputedStyle(img.parentElement).transform);
      assert(scale !== "none", "image is zoomed");
      await swipe(page, { x: 300, y: stage.y + stage.height / 2, dx: -150 });
      await page.waitForTimeout(400);
      assert((await dialog.textContent()).includes(`${pad(3 > total ? 1 : 3)} / ${pad(total)}`), "while zoomed, dragging pans instead of changing image");
      await dialog.getByRole("button", { name: "Fit" }).click();

      await closeBtn.click();
      await dialog.waitFor({ state: "detached" });
      equal(await page.evaluate(() => window.scrollY), scrollBefore, "scroll position restored");
      equal(await page.evaluate(() => "scrollLocked" in document.documentElement.dataset), false, "page scroll unlocked");
      equal(errors.length, 0, `no console errors (${errors.join(" | ")})`);
      await close();
    },
  ],
  [
    "desktop viewer: keyboard navigation and Escape",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await page.goto(`${ctx.BASE}/projects`);
      const href = await page.locator('section[aria-label="Projects"] a[href^="/projects/"]').first().getAttribute("href");
      await page.goto(`${ctx.BASE}${href}`);
      await page.locator('button[aria-label^="View image"]').first().click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await page.keyboard.press("ArrowRight");
      assert((await dialog.textContent()).includes("02 /"), "ArrowRight");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      await close();
    },
  ],
  [
    "drawings are never cropped",
    async (ctx) => {
      const { page, close } = await open(ctx, { width: 390, height: 844, mobile: true });
      await page.goto(`${ctx.BASE}/projects`);
      const links = await page.locator('section[aria-label="Projects"] a[href^="/projects/"]').evaluateAll((as) => as.map((a) => a.getAttribute("href")));
      let checked = 0;
      for (const href of links) {
        await page.goto(`${ctx.BASE}${href}`);
        const fits = await page.locator("img.object-contain").evaluateAll((imgs) => imgs.map((i) => getComputedStyle(i).objectFit));
        if (fits.length) {
          assert(fits.every((f) => f === "contain"), "drawings use object-fit: contain");
          checked++;
        }
      }
      assert(checked > 0, "at least one project with a drawing was checked");
      await close();
    },
  ],
  [
    "case study: labelled sections in sequence, and a floor plan shown whole",
    async (ctx) => {
      const { page, close, errors } = await open(ctx, { width: 390, height: 844, mobile: true });
      await page.goto(`${ctx.BASE}/projects/the-courtyard-residence`);
      const clean = await page
        .locator("article p.meta.flex")
        .evaluateAll((ps) => ps.map((p) => [...p.children].map((c) => c.textContent.trim()).join(" ")));
      assert(clean[0] === "01 / Spatial Planning", `first section label (${clean[0]})`);
      assert(clean.some((l) => /^02 \/ /.test(l)), "sections are numbered in order");
      assert(await page.getByText(/Demonstration concept/).isVisible(), "demo projects say so");

      const figure = page.locator("figure", { has: page.getByRole("button", { name: /full screen/ }) }).first();
      await figure.scrollIntoViewIfNeeded();
      const plan = figure.locator("img");
      const fit = await plan.evaluate((img) => {
        const box = img.parentElement.getBoundingClientRect();
        return { fit: getComputedStyle(img).objectFit, frame: box.width / box.height, natural: img.naturalWidth / img.naturalHeight };
      });
      equal(fit.fit, "contain", "plan uses object-fit: contain");
      assert(Math.abs(fit.frame - fit.natural) < 0.02, `frame follows the drawing's proportions (${fit.frame.toFixed(3)} vs ${fit.natural.toFixed(3)})`);
      await page.waitForTimeout(900);
      await shot(ctx, page, "floor-plan-390");
      equal(errors.length, 0, `no console errors (${errors.join(" | ")})`);
      await close();
    },
  ],
  [
    "floor plan full screen on a phone: deep zoom and panning",
    async (ctx) => {
      const { page, close } = await open(ctx, { width: 390, height: 844, mobile: true });
      await page.goto(`${ctx.BASE}/projects/the-courtyard-residence`);
      const open_ = page.getByRole("button", { name: /full screen/ }).first();
      await open_.scrollIntoViewIfNeeded();
      await open_.click();
      const dialog = page.getByRole("dialog");
      await dialog.waitFor();
      await page.waitForTimeout(500);
      await shot(ctx, page, "plan-viewer-390");
      await dialog.getByRole("button", { name: "Zoom" }).click();
      await page.waitForTimeout(600);
      const transform = await dialog.locator("img.object-contain").first().evaluate((img) => img.parentElement.style.transform);
      equal(transform, "scale(4.5)", "drawings zoom further than photographs");
      const counter = await dialog.locator("[aria-live]").first().textContent();
      const stage = await dialog.locator("img.object-contain").first().boundingBox();
      await swipe(page, { x: 200, y: stage.y + stage.height / 2, dx: -120, dy: -60 });
      await page.waitForTimeout(400);
      const origin = await dialog.locator("img.object-contain").first().evaluate((img) => img.parentElement.style.transformOrigin);
      assert(origin !== "50% 50%", `panning moves the view (${origin})`);
      equal(await dialog.locator("[aria-live]").first().textContent(), counter, "panning does not change image");
      await shot(ctx, page, "plan-viewer-zoomed-390");
      await close();
    },
  ],
];
