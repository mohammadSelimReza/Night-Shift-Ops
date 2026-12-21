import { test, expect, type Page } from "@playwright/test";

const ready = (page: Page) => expect.poll(() => page.evaluate(() => (window as any).__dq?.ready === true), { timeout: 40_000 }).toBe(true);

test("after closing the terminal, Enter and arrow keys still drive the conversation", async ({ page }) => {
  await page.goto("/?test=1&spawn=mayor");
  await ready(page);
  await page.keyboard.press("t");
  await expect(page.getByTestId("terminal")).toBeVisible();
  await page.keyboard.press("Shift+Escape");
  await expect(page.getByTestId("terminal")).toBeHidden();
  await page.keyboard.press("e");
  await expect(page.locator(".dialogue .progress")).toContainText("1/");
  await page.keyboard.press("Enter");
  await expect(page.locator(".dialogue .progress")).toContainText("2/");
  await page.keyboard.press("Enter");
  await expect(page.locator(".dialogue .option").first()).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator(".dialogue .option").first()).toBeFocused();
});
