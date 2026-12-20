import { test, expect, type Page } from "@playwright/test";

async function finishTeaching(page: Page) {
  for (let beat = 0; beat < 12; beat++) {
    if (await page.locator(".option").count()) {
      for (let i = 0; i < (await page.locator(".option").count()); i++) {
        await page.locator(".option").nth(i).click();
        if (await page.locator(".feedback.right").count()) break;
        await page.getByText("Try again").click();
      }
    }
    const next = page.locator(".actions .primary");
    const label = await next.innerText();
    await next.click();
    if (label.includes("ready")) return;
  }
  throw new Error("teaching never finished");
}

async function type(page: Page, line: string, wait = 400) {
  await page.keyboard.insertText(line);
  await page.keyboard.press("Enter");
  await page.waitForTimeout(wait);
}

test("Town Hall: talk, learn, solve in the real terminal, town lights up", async ({ page }) => {
  await page.goto("/?test=1&spawn=mayor");
  await expect.poll(() => page.evaluate(() => (window as any).__dq?.ready === true), { timeout: 30_000 }).toBe(true);
  await page.waitForTimeout(500);
  await page.keyboard.press("e");
  await expect(page.locator(".dialogue")).toBeVisible();
  await expect(page.locator(".field-line")).toHaveCount(0);
  await finishTeaching(page);

  await expect(page.locator(".xterm-rows")).toContainText("player@linux-town", { timeout: 20_000 });
  await type(page, "sudo -i", 800);
  await type(page, "player", 800);
  await type(page, "groupadd devs && groupadd -g 2000 ops");
  await type(page, "useradd -m -s /bin/bash -G devs aria && useradd -m -s /bin/bash -G devs bram");
  await type(page, 'useradd -m -s /bin/bash -u 1500 -c "Chen Wei" -G ops chen');
  await type(page, 'for u in aria bram chen; do echo "$u:Welcome-2026" | chpasswd; done', 1500);

  await expect(page.locator(".tracker li.done")).toHaveCount(4, { timeout: 15_000 });
  await expect(page.locator(".toast.xp")).toContainText("complete");
  await expect.poll(() => page.evaluate(() => (window as any).__dq.isLit("users-groups"))).toBe(true);
  await expect(page.locator(".xterm-rows")).not.toContainText("unable to resolve host");
  await page.keyboard.press("Shift+Escape");
  await expect(page.getByTestId("terminal")).toBeHidden();
  await page.waitForTimeout(1800);
  await page.screenshot({ path: "e2e/screenshots/town-hall-lit.png" });
});
