import { test, expect, type Page } from "@playwright/test";

const ready = (page: Page) => expect.poll(() => page.evaluate(() => (window as any).__dq?.ready === true), { timeout: 40_000 }).toBe(true);
const world = (page: Page) => page.evaluate(() => (window as any).__dq.world());

test("town → System Administration guild → back, and the world survives a reload", async ({ page }) => {
  await page.goto("/?test=1&world=town");
  await ready(page);
  expect(await world(page)).toBe("town");
  await page.evaluate(() => (window as any).__dq.enter("sysadmin"));
  await expect.poll(() => world(page), { timeout: 30_000 }).toBe("sysadmin");
  await page.reload();
  await page.goto("/?test=1");
  await ready(page);
  await expect.poll(() => world(page), { timeout: 30_000 }).toBe("sysadmin");
  await page.evaluate(() => (window as any).__dq.enter("town"));
  await expect.poll(() => world(page), { timeout: 30_000 }).toBe("town");
});

test("a locked guild refuses entry with a reason", async ({ page }) => {
  await page.goto("/?test=1&world=town");
  await ready(page);
  await page.evaluate(() => (window as any).__dq.tryDoor("networking"));
  await expect(page.locator(".toast").first()).toContainText(/Opens after System Administration|Coming soon/);
  expect(await world(page)).toBe("town");
});
