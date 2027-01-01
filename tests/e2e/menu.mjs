import { assert, equal, noHorizontalOverflow, open, shot } from "./helpers.mjs";

export const tests = [
  [
    "phone menu: opens full screen, locks scrolling, traps focus, closes with Escape",
    async (ctx) => {
      const { page, close, errors } = await open(ctx, { width: 390, height: 844, mobile: true });
      await page.goto(`${ctx.BASE}/about`);
      const before = await page.getByRole("button", { name: "Menu" }).boundingBox();
      assert(before.height >= 44, "menu button touch target");
      await page.getByRole("button", { name: "Menu" }).click();
      const dialog = page.getByRole("dialog", { name: "Menu" });
      await dialog.waitFor();
      await page.waitForTimeout(500);
      await shot(ctx, page, "menu-390");
      const closeBtn = dialog.getByRole("button", { name: "Close" });
      assert(await closeBtn.evaluate((b) => b === document.activeElement), "focus moves to Close");
      const after = await closeBtn.boundingBox();
      assert(Math.abs(after.y - before.y) < 2 && Math.abs(after.x + after.width - (before.x + before.width)) < 2, "Close sits exactly where Menu was");
      equal(await page.evaluate(() => "scrollLocked" in document.documentElement.dataset), true, "page scroll locked");
      assert(await dialog.getByRole("link", { name: /About/ }).evaluate((a) => a.getAttribute("aria-current") === "page"), "current page marked");

      // Focus stays inside the menu.
      for (let i = 0; i < 12; i++) await page.keyboard.press("Tab");
      assert(await dialog.evaluate((d) => d.contains(document.activeElement)), "focus trapped");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "detached" });
      equal(await page.evaluate(() => "scrollLocked" in document.documentElement.dataset), false, "scroll restored");
      assert(await page.getByRole("button", { name: "Menu" }).evaluate((b) => b === document.activeElement), "focus back on Menu");

      // Navigating closes it.
      await page.getByRole("button", { name: "Menu" }).click();
      await dialog.getByRole("link", { name: /Projects/ }).click();
      await page.waitForURL(`${ctx.BASE}/projects`);
      await dialog.waitFor({ state: "detached" });
      assert(await noHorizontalOverflow(page), "no overflow");
      equal(errors.length, 0, `no console errors (${errors.join(" | ")})`);
      await close();
    },
  ],
];
