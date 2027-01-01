import { assert, equal, noHorizontalOverflow, open, shot } from "./helpers.mjs";

const VIEWPORTS = [
  [320, 640],
  [360, 760],
  [360, 800],
  [375, 667],
  [390, 844],
  [393, 852],
  [414, 896],
  [430, 932],
  [844, 390], // phone in landscape
  [768, 1024],
  [1024, 768],
  [1366, 650], // short desktop window
  [1366, 768],
  [1440, 900],
  [1920, 1080],
];

async function projectPath(ctx) {
  const { page, close } = await open(ctx);
  await page.goto(`${ctx.BASE}/projects`);
  const href = await page.locator('section[aria-label="Projects"] a[href^="/projects/"]').first().getAttribute("href");
  await close();
  return href;
}

export const tests = [
  [
    "every public page fits every viewport, without errors or hydration warnings",
    async (ctx) => {
      const project = await projectPath(ctx);
      const pages = ["/", "/projects", project, "/about", "/contact"];
      const problems = [];
      for (const [width, height] of VIEWPORTS) {
        const mobile = width < 768 || height < 500;
        const v = await open(ctx, { width, height, mobile });
        for (const p of pages) {
          await v.page.goto(`${ctx.BASE}${p}`);
          await v.page.waitForTimeout(250);
          if (!(await noHorizontalOverflow(v.page))) problems.push(`overflow ${width}×${height} ${p}`);
          // Nothing clipped off the right edge.
          const clipped = await v.page.evaluate(() =>
            [...document.querySelectorAll("h1, h2, h3, p, a, li")]
              .filter((el) => {
                const r = el.getBoundingClientRect();
                return r.width > 0 && r.right > window.innerWidth + 1 && getComputedStyle(el).position !== "fixed";
              })
              .map((el) => el.textContent.trim().slice(0, 30)),
          );
          if (clipped.length) problems.push(`clipped ${width}px ${p}: ${clipped.slice(0, 3).join(", ")}`);
          const slug = p === "/" ? "home" : p.split("/").filter(Boolean).join("-");
          if ([320, 390, 1440].includes(width) || (width === 844 && p === "/") || (width === 1366 && height === 650 && p === "/")) {
            await shot(ctx, v.page, `${slug}-${width}x${height}`, p !== "/" || width < 768);
          }
        }
        if (v.errors.length) problems.push(`${width}px errors: ${v.errors.slice(0, 3).join(" | ")}`);
        await v.close();
      }
      equal(problems.length, 0, problems.join("\n    "));
    },
  ],
  [
    "readable text on phones: nothing visible below 12px",
    async (ctx) => {
      const v = await open(ctx, { width: 390, height: 844, mobile: true });
      const small = [];
      for (const p of ["/", "/projects", "/about", "/contact"]) {
        await v.page.goto(`${ctx.BASE}${p}`);
        const found = await v.page.evaluate(() =>
          [...document.querySelectorAll("body *")]
            .filter((el) => {
              if (!el.childNodes.length || ![...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) return false;
              const r = el.getBoundingClientRect();
              const cs = getComputedStyle(el);
              return r.width > 1 && r.height > 1 && cs.visibility !== "hidden" && parseFloat(cs.fontSize) < 12;
            })
            .map((el) => `${el.textContent.trim().slice(0, 24)} (${getComputedStyle(el).fontSize})`),
        );
        small.push(...found.map((f) => `${p}: ${f}`));
      }
      await v.close();
      equal(small.length, 0, small.join(", "));
    },
  ],
  [
    "the opening and the first project image do not shift the layout",
    async (ctx) => {
      const project = await projectPath(ctx);
      for (const [width, height] of [[390, 844], [375, 667], [1440, 900], [1366, 650]]) {
        for (const p of ["/", project]) {
          const v = await open(ctx, { width, height, mobile: width < 768 });
          await v.page.addInitScript(() => {
            window.__cls = 0;
            new PerformanceObserver((list) => {
              for (const e of list.getEntries()) if (!e.hadRecentInput) window.__cls += e.value;
            }).observe({ type: "layout-shift", buffered: true });
          });
          await v.page.goto(`${ctx.BASE}${p}`);
          await v.page.waitForTimeout(1500);
          const cls = await v.page.evaluate(() => window.__cls);
          assert(cls < 0.05, `${width}×${height} ${p}: layout shift ${cls.toFixed(3)}`);
          await v.close();
        }
      }
    },
  ],
];
