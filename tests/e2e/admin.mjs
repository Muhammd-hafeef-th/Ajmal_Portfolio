import path from "node:path";
import { assert, equal, login, open, shot } from "./helpers.mjs";

const FIXTURES = path.resolve("tests/e2e/fixtures");
const fixture = (f) => path.join(FIXTURES, f);
const PHOTOS = ["1600585154084-4e5fe7c39198.jpg", "1600607686527-6fb886090705.jpg", "1600585152220-90363fe7e115.jpg"];
const PLAN = "still-house-plan.png";

export const tests = [
  [
    "admin pages and the upload endpoint refuse visitors who are not signed in",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await page.goto(`${ctx.BASE}/admin/projects`);
      equal(new URL(page.url()).pathname, "/admin/login", "redirect");
      const sign = await page.request.post(`${ctx.BASE}/api/upload/sign`, { data: { kind: "image" } });
      equal(sign.status(), 401, "upload sign status");
      const local = await page.request.post(`${ctx.BASE}/api/upload/local`, { multipart: { file: { name: "x.jpg", mimeType: "image/jpeg", buffer: Buffer.from("x") } } });
      equal(local.status(), 401, "local upload status");
      await close();
    },
  ],
  [
    "only raster images can be uploaded: SVG is refused",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      const svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>');
      const res = await page.request.post(`${ctx.BASE}/api/upload/local`, { multipart: { file: { name: "plan.svg", mimeType: "image/svg+xml", buffer: svg } } });
      equal(res.status(), 415, "server refuses SVG");
      // The project image picker ignores SVG files.
      await page.goto(`${ctx.BASE}/admin/projects/new`);
      await page.setInputFiles('input[type="file"][multiple]', { name: "plan.svg", mimeType: "image/svg+xml", buffer: svg });
      await page.waitForTimeout(800);
      equal(await page.locator('select[aria-label="Layout"]').count(), 0, "SVG not added");
      await close();
    },
  ],
  [
    "a wrong password is rejected, the right one signs in",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await page.goto(`${ctx.BASE}/admin/login`);
      await page.fill('input[name="email"]', ctx.ADMIN.email);
      await page.fill('input[name="password"]', "not-the-password");
      await page.click('button[type="submit"]');
      await page.locator("p[role=alert]").waitFor();
      equal((await page.locator("p[role=alert]").textContent()).trim(), "Incorrect email or password.", "error text");
      await page.fill('input[name="password"]', ctx.ADMIN.password);
      await page.click('button[type="submit"]');
      await page.waitForURL(`${ctx.BASE}/admin`);
      await close();
    },
  ],
  [
    "create a project with uploads, keep it as a draft, preview, then publish",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await login(ctx, page);
      await page.goto(`${ctx.BASE}/admin/projects/new`);
      await page.fill('input[name="title"]', "Test Penthouse");
      equal(await page.inputValue('input[name="slug"]'), "test-penthouse", "auto slug");
      await page.selectOption('select[name="categoryId"]', { label: "Residential" });
      await page.fill('input[name="location"]', "Downtown Dubai");
      await page.fill('textarea[name="description"]', "A project created by the end-to-end tests.");
      await page.setInputFiles('input[type="file"][multiple]', [...PHOTOS, PLAN].map(fixture));
      await page.waitForFunction(() => document.querySelectorAll('select[aria-label="Layout"]').length === 4, null, { timeout: 60000 });
      // The plan: shown as a drawing, opening a labelled section.
      const layouts = page.locator('select[aria-label="Layout"]');
      await layouts.nth(3).selectOption("drawing");
      await page.locator('input[aria-label="Section label"]').nth(3).fill("Spatial Planning");
      await page.getByRole("button", { name: "Save draft" }).click();
      await page.waitForURL(/\/admin\/projects\/[a-f0-9]{24}\?created=1/, { timeout: 30000 });
      const editUrl = page.url().split("?")[0];
      equal((await page.request.get(`${ctx.BASE}/projects/test-penthouse`)).status(), 404, "draft is not public");
      await page.goto(`${ctx.BASE}/admin/preview/${editUrl.split("/").pop()}`);
      await page.getByText("Draft — not visible to visitors").waitFor();
      await page.goto(editUrl);
      await page.getByRole("button", { name: "Publish" }).click();
      await page.getByText("Published.", { exact: true }).waitFor({ timeout: 30000 });
      const r = await page.request.get(`${ctx.BASE}/projects/test-penthouse`);
      equal(r.status(), 200, "published status");
      const html = await r.text();
      assert(html.includes("Downtown Dubai"), "public page shows the location");
      assert(html.includes("Spatial Planning"), "public page shows the section label");
      assert(html.includes("Concept illustration"), "the plan is shown as a drawing");
      equal(errors.length, 0, `no errors (${errors.join(" | ")})`);
      await close();
    },
  ],
  [
    "a duplicate project address is rejected",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      await page.goto(`${ctx.BASE}/admin/projects/new`);
      await page.fill('input[name="title"]', "Test Penthouse"); // created by the previous test
      await page.getByRole("button", { name: "Save draft" }).click();
      await page.getByText("Already in use").waitFor({ timeout: 15000 });
      await close();
    },
  ],
  [
    "projects can be reordered with the keyboard and the order persists",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      await page.goto(`${ctx.BASE}/admin/projects`);
      const rows = page.locator("ul.divide-y > li");
      const second = (await rows.nth(1).locator("a.block").textContent()).trim();
      const handle = rows.nth(1).getByRole("button", { name: "Drag to reorder" });
      await handle.focus();
      await page.keyboard.press("Space");
      await page.waitForTimeout(200);
      await page.keyboard.press("ArrowUp");
      await page.waitForTimeout(200);
      await page.keyboard.press("Space");
      await page.getByText("Order saved.").waitFor({ timeout: 15000 });
      await page.reload();
      equal((await page.locator("ul.divide-y > li").first().locator("a.block").textContent()).trim(), second, "moved project is first");
      await close();
    },
  ],
  [
    "profile and settings edits are validated and appear on the website",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      await page.goto(`${ctx.BASE}/admin/profile`);
      await page.fill('input[name="instagram"]', "not a url");
      await page.getByRole("button", { name: "Save profile" }).click();
      await page.getByText("Enter a full URL").waitFor();
      await page.fill('input[name="instagram"]', "https://instagram.com/e2e.test");
      await page.getByRole("button", { name: "Save profile" }).click();
      await page.getByText("Profile saved and published.").waitFor({ timeout: 15000 });
      assert((await (await page.request.get(`${ctx.BASE}/contact`)).text()).includes("instagram.com/e2e.test"), "contact shows instagram");

      await page.goto(`${ctx.BASE}/admin/settings`);
      await page.fill('textarea[name="heroIntro"]', "Intro written by the e2e test (isolated database).");
      await page.getByRole("button", { name: "Save settings" }).click();
      await page.getByText("Settings saved and published.").waitFor({ timeout: 15000 });
      assert((await (await page.request.get(`${ctx.BASE}/`)).text()).includes("Intro written by the e2e test"), "home shows new intro");
      await shot(ctx, page, "admin-settings", true);
      await close();
    },
  ],
  [
    "signing out ends the session",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await login(ctx, page);
      await page.getByRole("button", { name: "Sign out" }).click();
      await page.waitForURL(/\/admin\/login/);
      await page.goto(`${ctx.BASE}/admin`);
      equal(new URL(page.url()).pathname, "/admin/login", "redirect after sign out");
      await close();
    },
  ],
  [
    "a slow admin page shows the top progress bar, ignores repeat clicks, then hides it",
    async (ctx) => {
      const { page, close, errors } = await open(ctx);
      await login(ctx, page);
      await page.goto(`${ctx.BASE}/admin`);
      let slowFetches = 0;
      // Hold back the page data for the projects page (and its prefetch) for a moment.
      await page.route(/\/admin\/projects(\?.*)?$/, async (route) => {
        if (route.request().headers()["rsc"]) {
          slowFetches++;
          await new Promise((r) => setTimeout(r, 1500));
        }
        await route.continue().catch(() => {});
      });
      const bar = page.locator("[data-nav-progress] > div");
      const opacity = () => bar.evaluate((el) => Number(getComputedStyle(el).opacity));
      equal(await opacity(), 0, "hidden at rest");
      const link = page.getByRole("navigation").getByRole("link", { name: "Projects", exact: true });
      await link.click();
      await page.waitForTimeout(400);
      assert((await opacity()) > 0.5, "bar visible while the page loads");
      assert(new URL(page.url()).pathname === "/admin", "current page stays until the next is ready");
      const before = slowFetches;
      await link.click();
      await link.click();
      await page.waitForURL(/\/admin\/projects$/);
      await page.waitForFunction(() => Number(getComputedStyle(document.querySelector("[data-nav-progress] > div")).opacity) === 0, null, { timeout: 3000 });
      assert(slowFetches === before, "repeat clicks on the pending link start no new request");
      // Back: the bar never sticks.
      await page.unroute(/\/admin\/projects(\?.*)?$/);
      await page.goBack();
      await page.waitForURL(/\/admin$/);
      await page.waitForFunction(() => Number(getComputedStyle(document.querySelector("[data-nav-progress] > div")).opacity) === 0, null, { timeout: 3000 });
      equal(errors.length, 0, errors.join("\n"));
      await close();
    },
  ],
];
