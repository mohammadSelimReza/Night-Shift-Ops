import { test, expect } from "@playwright/test";

test("the town renders with HUD, game socket and terminal", async ({ page }) => {
  await page.goto("/?test=1");
  await expect.poll(() => page.evaluate(() => (window as any).__dq?.ready === true), { timeout: 30_000 }).toBe(true);
  const lit = await page.evaluate(() => {
    const c = document.querySelector("canvas#world") as HTMLCanvasElement;
    const gl = c.getContext("webgl2", { preserveDrawingBuffer: true }) as WebGL2RenderingContext;
    const px = new Uint8Array(4);
    gl.readPixels(c.width / 2, c.height / 2, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px);
    return px[0] + px[1] + px[2];
  });
  expect(lit).toBeGreaterThan(0);
  await expect(page.getByText("XP")).toBeVisible();
  await page.keyboard.press("h");
  await expect(page.locator(".pip-hint")).toBeVisible();
  await page.keyboard.press("h");
  await expect(page.locator(".pip-hint")).toBeHidden();
  await page.keyboard.press(" ");
  await expect.poll(() => page.evaluate(() => (window as any).__dq.playerHeight())).toBeGreaterThan(0.3);
  const before = await page.evaluate(() => (window as any).__dq.character());
  await page.keyboard.press("c");
  await expect.poll(() => page.evaluate(() => (window as any).__dq.character())).not.toBe(before);
  await page.keyboard.press("j");
  await expect(page.locator(".journal")).toContainText("System Administration");
  await page.keyboard.press("Escape");
  await expect(page.locator(".journal")).toBeHidden();
  await page.keyboard.press("t");
  await expect(page.locator(".xterm-rows")).toContainText("player@linux-town", { timeout: 15_000 });
  await page.screenshot({ path: "e2e/screenshots/town.png" });
});
