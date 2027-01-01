import { assert, db, equal, open, shot } from "./helpers.mjs";

export const tests = [
  [
    "phone footer: clear hierarchy, real links, readable sizes, back to top",
    async (ctx) => {
      const { page, close, errors } = await open(ctx, { width: 390, height: 844, mobile: true });
      const profile = await (await db(ctx)).collection("profiles").findOne({ key: "main" });
      await page.goto(`${ctx.BASE}/about`);
      const footer = page.locator("footer");
      await footer.scrollIntoViewIfNeeded();
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(300);
      await shot(ctx, page, "footer-390");

      await footer.getByText("Get in touch.").waitFor();
      const email = footer.locator(`a[href="mailto:${profile.email}"]`).filter({ visible: true });
      assert(await email.isVisible(), "email row");
      const size = await email.locator("span span").nth(1).evaluate((s) => parseFloat(getComputedStyle(s).fontSize));
      assert(size >= 16 && size <= 18, `email at ${size}px`);
      const row = await email.boundingBox();
      assert(row.height >= 44 && row.width > 300, "the whole row is the link");
      equal(await footer.locator('a[href^="tel:"]').filter({ visible: true }).count(), 1, "phone row");
      if (profile.whatsapp) equal(await footer.locator('a[href^="https://wa.me/"]').filter({ visible: true }).count(), 1, "whatsapp row");
      for (const s of ["Behance", "LinkedIn", "Instagram"]) {
        const configured = !!profile[s.toLowerCase()];
        equal(await footer.getByRole("link", { name: new RegExp(`^${s}`) }).filter({ visible: true }).count(), configured ? 1 : 0, `${s} shown only when configured`);
      }
      await footer.getByRole("button", { name: /Back to top/ }).click();
      await page.waitForFunction(() => window.scrollY === 0, null, { timeout: 4000 });

      // On /contact the page already says it: no second contact block.
      await page.goto(`${ctx.BASE}/contact`);
      equal(await page.locator("footer").getByText("Get in touch.").count(), 0, "no duplicate contact block on /contact");
      equal(errors.length, 0, `no console errors (${errors.join(" | ")})`);
      await close();
    },
  ],
  [
    "desktop footer keeps its four-column layout",
    async (ctx) => {
      const { page, close } = await open(ctx);
      await page.goto(`${ctx.BASE}/`);
      const grid = page.locator("footer > div.grid-12");
      assert(await grid.isVisible(), "desktop footer visible");
      equal(await page.locator("footer").getByText("Get in touch.").filter({ visible: true }).count(), 0, "phone layout hidden on desktop");
      await close();
    },
  ],
];
