import path from "node:path";
import mongoose from "mongoose";

export function assert(cond, message) {
  if (!cond) throw new Error(`Assertion failed: ${message}`);
}

export function equal(actual, expected, message) {
  if (actual !== expected) throw new Error(`${message}: expected ${JSON.stringify(expected)}, got ${JSON.stringify(actual)}`);
}

/** A page that records console errors, page errors and hydration warnings. */
export async function open(ctx, { width = 1440, height = 900, mobile = false, reducedMotion = "no-preference" } = {}) {
  const context = await ctx.browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: mobile ? 2 : 1,
    isMobile: mobile,
    hasTouch: mobile,
    reducedMotion,
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(`pageerror: ${e.message}`));
  page.on("console", (m) => {
    if (m.type() !== "error" && !/hydrat/i.test(m.text())) return;
    // Next's dev overlay sometimes logs HMR socket noise; ignore only that.
    if (/webpack-hmr|_next\/webpack|Fast Refresh/i.test(m.text())) return;
    const at = m.location();
    errors.push(`console: ${m.text().slice(0, 300)} @ ${page.url()} (${at.url.split("/").pop()}:${at.lineNumber})`);
  });
  page.on("dialog", (d) => d.accept());
  return { page, context, errors, close: () => context.close() };
}

export async function shot(ctx, page, name, fullPage = false) {
  if (!ctx.shots) return;
  if (fullPage) {
    // Scroll through once so scroll-reveal content has appeared, then return.
    const y = await page.evaluate(() => window.scrollY);
    const height = await page.evaluate(() => document.documentElement.scrollHeight);
    for (let at = 0; at < height; at += 500) {
      await page.evaluate((v) => window.scrollTo(0, v), at);
      await page.waitForTimeout(60);
    }
    await page.evaluate((v) => window.scrollTo(0, v), y);
  }
  await page.addStyleTag({ content: "nextjs-portal{display:none!important}" }); // dev-only badge
  await page.waitForTimeout(1300); // let entrance animations finish
  await page.screenshot({ path: path.join(ctx.out, `${name}.png`), fullPage });
}

export async function login(ctx, page) {
  await page.goto(`${ctx.BASE}/admin/login`);
  await page.fill('input[name="email"]', ctx.ADMIN.email);
  await page.fill('input[name="password"]', ctx.ADMIN.password);
  await page.click('button[type="submit"]');
  await page.waitForURL(`${ctx.BASE}/admin`);
}

/** Direct access to the throwaway test database (never the real one). */
export async function db(ctx) {
  if (mongoose.connection.readyState !== 1) await mongoose.connect(ctx.MONGODB_URI);
  assert(/portfolio_e2e/.test(ctx.MONGODB_URI), "tests must only ever use the e2e database");
  return mongoose.connection.db;
}

/**
 * Database edits made by a test bypass the site's cache. Saving the settings
 * form in the admin publishes (revalidates) everything, like a real edit.
 */
export async function republish(ctx, page) {
  await page.goto(`${ctx.BASE}/admin/settings`);
  await page.getByRole("button", { name: "Save settings" }).click();
  await page.getByText("Settings saved and published.").waitFor({ timeout: 20000 });
}

export async function noHorizontalOverflow(page) {
  return page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
}

/** A horizontal touch swipe (real touch pointer events, via the DevTools protocol). */
export async function swipe(page, { x, y, dx, dy = 0, steps = 8 }) {
  const client = await page.context().newCDPSession(page);
  const point = (px, py) => [{ x: px, y: py, id: 1 }];
  await client.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: point(x, y) });
  for (let i = 1; i <= steps; i++) {
    await client.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: point(x + (dx * i) / steps, y + (dy * i) / steps) });
    await page.waitForTimeout(16);
  }
  await client.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await client.detach();
}
