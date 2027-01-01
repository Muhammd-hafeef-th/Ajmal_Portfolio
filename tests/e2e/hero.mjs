import { assert, db, equal, login, noHorizontalOverflow, open, republish, shot } from "./helpers.mjs";

/**
 * The typographic opening and the project chapters ("Selected work") below it.
 * Read-only tests come first; later ones change the throwaway content and
 * restore it.
 */

const HERO = "section.hero-cover";
const CHAPTERS = "#work article";
const settle = (page) => page.waitForTimeout(1400); // entrance animations: 0.8–1.2 s

async function settings(ctx) {
  return (await db(ctx)).collection("settings").findOne({ key: "main" });
}
async function projectBy(ctx, filter) {
  return (await db(ctx)).collection("projects").findOne(filter);
}
async function chapterHrefs(page) {
  return page.locator(`${CHAPTERS} > a`).evaluateAll((as) => as.map((a) => a.getAttribute("href")));
}
async function saveShowcase(page) {
  await page.getByRole("button", { name: "Save showcase" }).click();
  await page.getByText("Showcase saved and published.").waitFor({ timeout: 20000 });
}
async function saveOpening(page) {
  await page.getByRole("button", { name: "Save opening" }).click();
  try {
    await page.getByText("Opening saved and published.").waitFor({ timeout: 20000 });
  } catch (e) {
    const status = await page.locator("#opening [role=status]").textContent().catch(() => "");
    const invalid = await page.locator("#opening [aria-invalid=true]").evaluateAll((els) =>
      els.map((el) => `${el.getAttribute("name")}=${JSON.stringify(el.value)}: ${el.closest("label")?.querySelector(".text-red-700")?.textContent ?? ""}`),
    );
    throw new Error(`opening not saved (status: "${status}", invalid: ${invalid.join("; ")})`, { cause: e });
  }
}
const rows = (page) => page.locator("#hero ul > li");

/** Geometry of the opening, measured in the browser. */
async function measure(page) {
  return page.evaluate((sel) => {
    const hero = document.querySelector(sel);
    const r = hero.getBoundingClientRect();
    const lines = [...hero.querySelectorAll(".hero-line-inner")].map((el) => {
      const b = el.getBoundingClientRect();
      return { text: el.textContent, left: b.left, right: b.right };
    });
    const info = hero.querySelector(".hero-info").getBoundingClientRect();
    const h1 = hero.querySelector("h1");
    return {
      bottom: r.bottom,
      left: r.left,
      right: r.right,
      contentRight: r.right - parseFloat(getComputedStyle(hero).paddingRight),
      vh: window.innerHeight,
      vw: window.innerWidth,
      infoBottom: info.bottom,
      fontSize: parseFloat(getComputedStyle(h1).fontSize),
      lines,
    };
  }, HERO);
}

export const tests = [
  [
    "desktop: a typographic cover with the heading, the imprint line and no photograph",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await page.goto(`${ctx.BASE}/`);
      await settle(page);
      const lines = await page.locator(`${HERO} .hero-line`).allTextContents();
      equal(JSON.stringify(lines.map((l) => l.trim())), JSON.stringify(["Interior", "Design &", "Visualization."]), "heading lines");
      assert(await page.locator(`${HERO} .hero-line-step`).count() === 1, "second line is stepped");
      equal(await page.locator(`${HERO} img, ${HERO} video, ${HERO} picture`).count(), 0, "no photograph or video in the cover");
      equal(await page.locator('[aria-roledescription="carousel"]').count(), 0, "no carousel");

      const header = page.locator("header");
      for (const name of ["Projects", "About", "Contact"]) {
        assert(await header.getByRole("link", { name, exact: true }).first().isVisible(), `${name} in the header`);
      }
      const info = page.locator(`${HERO} .hero-info`);
      assert((await info.textContent()).includes("Dubai"), "location in the imprint line");
      assert(await info.getByRole("link", { name: /Explore projects/ }).isVisible(), "explore link");

      const m = await measure(page);
      assert(m.bottom <= m.vh + 1, `cover fits the first screen (bottom ${Math.round(m.bottom)} / ${m.vh})`);
      for (const l of m.lines) assert(l.right <= m.contentRight + 1, `"${l.text}" stays inside the frame`);
      // The stepped line starts on the same column as the location.
      const step = await page.locator(`${HERO} .hero-line-step .hero-line-inner`).boundingBox();
      const loc = await info.locator("p").nth(1).boundingBox();
      assert(Math.abs(step.x - loc.x) < 12, `stepped line aligns with the location column (${Math.round(step.x)} vs ${Math.round(loc.x)})`);
      await shot(ctx, page, "hero-desktop-1440");
      equal(errors.length, 0, `no console errors (${errors.join(" | ")})`);
      await close();
    },
  ],
  [
    "phone (390×844): the cover fits, the heading is large and nothing overflows",
    async (ctx) => {
      const { page, close, errors } = await open(ctx, { width: 390, height: 844, mobile: true });
      await page.goto(`${ctx.BASE}/`);
      await settle(page);
      const m = await measure(page);
      assert(m.bottom <= m.vh + 1, `cover fits (bottom ${Math.round(m.bottom)})`);
      assert(m.infoBottom <= m.vh, "imprint line visible without scrolling");
      assert(m.fontSize >= 38, `heading is at least 38px (${m.fontSize})`);
      for (const l of m.lines) assert(l.right <= m.contentRight + 1, `"${l.text}" fits (${Math.round(l.right)} / ${Math.round(m.contentRight)})`);
      assert(await noHorizontalOverflow(page), "no horizontal overflow");
      const explore = await page.getByRole("link", { name: /Explore projects/ }).boundingBox();
      assert(explore.height >= 40, `explore link touch target is ${Math.round(explore.height)}px tall`);
      await shot(ctx, page, "hero-phone-390");
      equal(errors.length, 0, `no console errors (${errors.join(" | ")})`);
      await close();
    },
  ],
  [
    "the cover fits every reviewed viewport, from 320×640 to 1920×1080",
    async (ctx) => {
      const sizes = [
        [320, 640], [360, 800], [375, 667], [390, 844], [393, 852], [430, 932],
        [768, 1024], [1024, 768], [1366, 768], [1440, 900], [1920, 1080],
      ];
      for (const [width, height] of sizes) {
        const v = await open(ctx, { width, height, mobile: width < 768 });
        await v.page.goto(`${ctx.BASE}/`);
        await settle(v.page);
        const m = await measure(v.page);
        assert(m.bottom <= m.vh + 1, `${width}×${height}: cover bottom ${Math.round(m.bottom)} > ${m.vh}`);
        assert(m.infoBottom <= m.vh, `${width}×${height}: imprint line below the fold`);
        for (const l of m.lines) assert(l.right <= m.contentRight + 1, `${width}×${height}: "${l.text}" overflows`);
        assert(await noHorizontalOverflow(v.page), `${width}×${height}: horizontal overflow`);
        await shot(ctx, v.page, `hero-${width}x${height}`);
        await v.close();
      }
    },
  ],
  [
    "“Explore projects” scrolls to the work and moves focus there",
    async (ctx) => {
      for (const reducedMotion of ["no-preference", "reduce"]) {
        const { page, close } = await open(ctx, { width: 390, height: 844, mobile: true, reducedMotion });
        await page.goto(`${ctx.BASE}/`);
        await page.getByRole("link", { name: /Explore projects/ }).click();
        await page.waitForTimeout(reducedMotion === "reduce" ? 200 : 1400);
        const top = await page.locator("#work").evaluate((el) => el.getBoundingClientRect().top);
        assert(Math.abs(top) < 40, `${reducedMotion}: work section at the top (${Math.round(top)})`);
        equal(await page.evaluate(() => document.activeElement?.id), "work", `${reducedMotion}: focus moved to the work`);
        equal(new URL(page.url()).hash, "#work", "address reflects the section");
        await close();
      }
    },
  ],
  [
    "reduced motion: the heading is shown at once, without the scroll drift",
    async (ctx) => {
      const { page, close } = await open(ctx, { reducedMotion: "reduce" });
      await page.goto(`${ctx.BASE}/`);
      await page.waitForTimeout(150);
      const opacity = await page.locator(`${HERO} .hero-line-inner`).last().evaluate((el) => getComputedStyle(el).opacity);
      equal(opacity, "1", "heading visible immediately");
      await page.mouse.wheel(0, 400);
      await page.waitForTimeout(300);
      const transform = await page.locator(`${HERO} h1`).evaluate((el) => getComputedStyle(el.parentElement).transform);
      assert(transform === "none" || transform === "matrix(1, 0, 0, 1, 0, 0)", `no drift (${transform})`);
      await close();
    },
  ],
  [
    "project chapters: numbered, varied, each one link to its project, none repeated",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await page.goto(`${ctx.BASE}/`);
      const s = await settings(ctx);
      const hrefs = await chapterHrefs(page);
      equal(hrefs.length, s.heroProjects.length, "one chapter per showcase project");
      equal(new Set(hrefs).size, hrefs.length, "no project repeated");
      const first = await projectBy(ctx, { _id: s.heroProjects[0].project });
      equal(hrefs[0], `/projects/${first.slug}`, "showcase order");
      const total = String(hrefs.length).padStart(2, "0");
      await page.locator(CHAPTERS).first().getByText(`01 / ${total}`).filter({ visible: true }).first().waitFor();
      // Each chapter's link is named by its title.
      const named = await page.locator(`${CHAPTERS} > a`).evaluateAll((as) =>
        as.every((a) => document.getElementById(a.getAttribute("aria-labelledby"))?.textContent.trim().length > 0),
      );
      assert(named, "chapter links are labelled by their titles");
      // Compositions differ: the frames are not all the same width.
      const widths = await page.locator(`${CHAPTERS} [style*="--ar-d"]`).evaluateAll((frames) => frames.map((f) => f.offsetWidth));
      assert(new Set(widths).size > 1, `varied compositions (${widths.join(", ")})`);
      // No rounded corners, shadows or overlays on the photographs.
      const styled = await page.locator(`${CHAPTERS} .focal-img`).evaluateAll((imgs) =>
        imgs.some((i) => {
          const c = getComputedStyle(i.closest('[style*="--ar-d"]'));
          return c.borderRadius !== "0px" || c.boxShadow !== "none";
        }),
      );
      assert(!styled, "plain photographs");
      await page.locator("#work").scrollIntoViewIfNeeded();
      await shot(ctx, page, "showcase-desktop-1440", true);

      // The whole photograph opens the project.
      await page.locator(`${CHAPTERS} .focal-img`).nth(1).scrollIntoViewIfNeeded();
      await page.locator(`${CHAPTERS} .focal-img`).nth(1).click();
      await page.waitForURL(`${ctx.BASE}${hrefs[1]}`);
      equal(errors.length, 0, `no console errors (${errors.join(" | ")})`);
      await close();
    },
  ],
  [
    "phone: chapters stack in one column with readable captions",
    async (ctx) => {
      const { page, close } = await open(ctx, { width: 390, height: 844, mobile: true });
      await page.goto(`${ctx.BASE}/`);
      await page.locator("#work").scrollIntoViewIfNeeded();
      const titles = await page.locator(`${CHAPTERS} h3:visible`).evaluateAll((hs) => hs.map((h) => parseFloat(getComputedStyle(h).fontSize)));
      assert(titles.length >= 3 && titles.every((f) => f >= 22 && f <= 32), `title sizes ${titles.join(", ")}`);
      const boxes = await page.locator(CHAPTERS).evaluateAll((as) => as.map((a) => a.getBoundingClientRect()));
      for (let i = 1; i < boxes.length; i++) {
        const gap = boxes[i].top - boxes[i - 1].bottom;
        assert(gap >= 48 && gap <= 96, `space between chapters ${Math.round(gap)}px`);
      }
      assert(await noHorizontalOverflow(page), "no horizontal overflow");
      await shot(ctx, page, "showcase-phone-390", true);
      await close();
    },
  ],
  [
    "admin: the opening text, arrangement, label and drawing reach the homepage",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await login(ctx, page);
      await page.goto(`${ctx.BASE}/admin/settings`);
      // The form fills in the saved values once it has hydrated.
      await page.waitForFunction(() => document.querySelector('#opening textarea[name="heading"]')?.value.length > 0);
      const panel = page.locator("#opening");
      const heading = panel.getByLabel("Heading");
      const before = await heading.inputValue();
      await heading.fill("Interiors\nand Visual\nStories.");
      await panel.getByLabel("Flush left").check();
      await panel.getByLabel("Scroll prompt").fill("See the work");
      await panel.getByLabel("Show the small architectural line drawing").uncheck();
      await shot(ctx, page, "admin-settings", true);
      await saveOpening(page);

      const v = await open(ctx);
      await v.page.goto(`${ctx.BASE}/`);
      const lines = (await v.page.locator(`${HERO} .hero-line`).allTextContents()).map((l) => l.trim());
      equal(JSON.stringify(lines), JSON.stringify(["Interiors", "and Visual", "Stories."]), "new heading");
      equal(await v.page.locator(`${HERO} .hero-line-step`).count(), 0, "flush left");
      equal(await v.page.locator(`${HERO} figure`).count(), 0, "no drawing");
      assert(await v.page.getByRole("link", { name: /See the work/ }).isVisible(), "new label");
      await v.close();

      // Validation: more than four lines is refused.
      await heading.fill("One\nTwo\nThree\nFour\nFive");
      await page.getByRole("button", { name: "Save opening" }).click();
      await page.getByText("Please check the highlighted fields.").waitFor();

      // Restore.
      await heading.fill(before);
      await panel.getByLabel(/Stepped/).check();
      await panel.getByLabel("Scroll prompt").fill("Explore projects");
      await panel.getByLabel("Show the small architectural line drawing").check();
      await saveOpening(page);
      equal(errors.length, 0, `no console errors (${errors.join(" | ")})`);
      await close();
    },
  ],
  [
    "admin: showcase focal points, a phone image and the order reach the homepage",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await login(ctx, page);
      await page.goto(`${ctx.BASE}/admin/settings`);
      const count = await rows(page).count();
      assert(count >= 3, `showcase lists ${count} projects`);

      await rows(page).first().getByRole("button", { name: "Edit" }).click();
      const desktop = page.getByRole("slider", { name: "Desktop crop focal point" });
      const b = await desktop.boundingBox();
      await desktop.click({ position: { x: b.width * 0.2, y: b.height * 0.3 } });
      await page.getByText("20% · 30%").waitFor();
      const phone = page.getByRole("slider", { name: "Phone crop focal point" });
      const pb = await phone.boundingBox();
      await phone.click({ position: { x: pb.width * 0.7, y: pb.height * 0.5 } });
      // A separate phone image: the second gallery image in the phone strip.
      const strips = rows(page).first().locator("div.overflow-x-auto");
      await strips.nth(1).locator("button[title]").nth(1).click();
      await saveShowcase(page);

      const home = await (await page.request.get(`${ctx.BASE}/`)).text();
      assert(home.includes("--fx:20%") || home.includes("--fx: 20%"), "desktop focal point on the homepage");
      assert(home.includes("--mx:70%") || home.includes("--mx: 70%"), "phone focal point on the homepage");
      assert(/<source media="\(min-width: 768px\)"/.test(home), "separate phone image uses <picture>");

      // "Show first" on the third project.
      const s = await settings(ctx);
      const third = await projectBy(ctx, { _id: s.heroProjects[2].project });
      await rows(page).nth(2).getByRole("button", { name: "Show first" }).click();
      await saveShowcase(page);
      const view = await ctx.browser.newPage();
      await view.goto(`${ctx.BASE}/`);
      equal((await chapterHrefs(view))[0], `/projects/${third.slug}`, "moved first");
      await view.close();
      equal(errors.length, 0, `no console errors (${errors.join(" | ")})`);
      await close();
    },
  ],
  [
    "a showcase image removed from its project falls back to the cover",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      const d = await db(ctx);
      const s = await settings(ctx);
      const p = await projectBy(ctx, { _id: s.heroProjects[0].project });
      const cover = p.images.find((i) => i.key === p.coverKey) ?? p.images[0];
      await d.collection("settings").updateOne({ key: "main" }, { $set: { "heroProjects.0.imageKey": "no-longer-exists", "heroProjects.0.mobileImageKey": "" } });
      await republish(ctx, page);
      const v = await ctx.browser.newPage();
      await v.goto(`${ctx.BASE}/`);
      const src = await v.locator(`${CHAPTERS} img`).first().getAttribute("src");
      assert(decodeURIComponent(src).includes(cover.url), `falls back to the cover (${src})`);
      await v.close();
      await close();
    },
  ],
  [
    "older settings (autoplay on, no opening text saved) still render calmly",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await login(ctx, page);
      const d = await db(ctx);
      const before = await settings(ctx);
      await d.collection("settings").updateOne(
        { key: "main" },
        { $set: { heroAutoplay: true, heroInterval: 3 }, $unset: { heroHeading: "", heroLayout: "", heroExploreLabel: "", heroDrawing: "" } },
      );
      await republish(ctx, page);
      const v = await open(ctx);
      await v.page.goto(`${ctx.BASE}/`);
      const first = await chapterHrefs(v.page);
      await v.page.waitForTimeout(4000);
      equal(JSON.stringify(await chapterHrefs(v.page)), JSON.stringify(first), "nothing moves on its own");
      equal(await v.page.getByRole("button", { name: "Pause" }).count(), 0, "no carousel controls");
      equal((await v.page.locator(`${HERO} .hero-line`).first().textContent()).trim(), "Interior", "default heading");
      equal(v.errors.length, 0, `no console errors (${v.errors.join(" | ")})`);
      await v.close();
      await d.collection("settings").updateOne({ key: "main" }, { $set: { heroAutoplay: before.heroAutoplay ?? false, heroHeading: before.heroHeading, heroLayout: before.heroLayout ?? "stepped", heroExploreLabel: before.heroExploreLabel ?? "Explore projects", heroDrawing: before.heroDrawing ?? true } });
      await republish(ctx, page);
      equal(errors.length, 0, "no admin errors");
      await close();
    },
  ],
  [
    "long project names wrap cleanly from 320px to desktop",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      const s = await settings(ctx);
      const d = await db(ctx);
      const id = s.heroProjects[0].project;
      const before = (await projectBy(ctx, { _id: id })).title;
      await d.collection("projects").updateOne({ _id: id }, { $set: { title: "The Lantern House — A Courtyard Residence for Three Generations" } });
      await republish(ctx, page);
      for (const width of [320, 390, 1440]) {
        const v = await open(ctx, { width, height: width < 768 ? 700 : 900, mobile: width < 768 });
        await v.page.goto(`${ctx.BASE}/`);
        await v.page.locator("#work").scrollIntoViewIfNeeded();
        assert(await noHorizontalOverflow(v.page), `no horizontal overflow at ${width}px`);
        await v.close();
      }
      await d.collection("projects").updateOne({ _id: id }, { $set: { title: before } });
      await republish(ctx, page);
      await close();
    },
  ],
  [
    "unpublished and deleted showcase projects are skipped, with no broken links",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      const s = await settings(ctx);
      const [a, b] = await Promise.all(s.heroProjects.slice(0, 2).map((h) => projectBy(ctx, { _id: h.project })));

      await page.goto(`${ctx.BASE}/admin/projects/${a._id}`);
      await page.getByRole("button", { name: "Unpublish" }).click();
      await page.getByText("Saved as draft.").waitFor({ timeout: 20000 });
      let home = await (await page.request.get(`${ctx.BASE}/`)).text();
      assert(!home.includes(`/projects/${a.slug}"`), "unpublished project is not linked anywhere on the homepage");
      await page.goto(`${ctx.BASE}/admin/settings`);
      await page.getByText("unpublished, so the website skips").waitFor();

      await page.goto(`${ctx.BASE}/admin/projects/${b._id}`);
      await page.getByRole("button", { name: "Delete project" }).click();
      await page.waitForURL(`${ctx.BASE}/admin/projects`);
      home = await (await page.request.get(`${ctx.BASE}/`)).text();
      assert(!home.includes(`/projects/${b.slug}"`), "deleted project is gone from the homepage");
      const after = await settings(ctx);
      assert(!after.heroProjects.some((h) => String(h.project) === String(b._id)), "deleted project removed from the showcase settings");

      await page.goto(`${ctx.BASE}/admin/projects/${a._id}`);
      await page.getByRole("button", { name: "Publish" }).click();
      await page.getByText("Published.", { exact: true }).waitFor({ timeout: 20000 });
      await close();
    },
  ],
  [
    "no showcase configured: the first published projects are shown",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      await page.goto(`${ctx.BASE}/admin/settings`);
      while ((await rows(page).count()) > 0) await rows(page).last().getByRole("button", { name: "Remove" }).click();
      await page.getByText("No showcase projects chosen").waitFor();
      await saveShowcase(page);
      equal((await settings(ctx)).heroProjects.length, 0, "showcase saved empty");
      const v = await ctx.browser.newPage();
      await v.goto(`${ctx.BASE}/`);
      const hrefs = await chapterHrefs(v);
      assert(hrefs.length >= 1, `falls back to published projects (${hrefs.join(", ")})`);
      await v.close();
      await close();
    },
  ],
  [
    "no published project at all: the cover alone, with no empty section or broken link",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await login(ctx, page);
      const d = await db(ctx);
      const published = await d.collection("projects").find({ status: "published" }).project({ _id: 1 }).toArray();
      await d.collection("projects").updateMany({}, { $set: { status: "draft" } });
      await republish(ctx, page);
      const v = await open(ctx);
      await v.page.goto(`${ctx.BASE}/`);
      equal(await v.page.locator("#work").count(), 0, "no empty work section");
      equal(await v.page.locator('a[href^="/projects/"]').count(), 0, "no links to projects");
      assert(await v.page.locator(`${HERO} h1`).isVisible(), "cover still shown");
      equal(v.errors.length, 0, `no console errors (${v.errors.join(" | ")})`);
      await v.close();
      await d.collection("projects").updateMany({ _id: { $in: published.map((p) => p._id) } }, { $set: { status: "published" } });
      await republish(ctx, page);
      equal(errors.length, 0, "no admin errors");
      await close();
    },
  ],
];
