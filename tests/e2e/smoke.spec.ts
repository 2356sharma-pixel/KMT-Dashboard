import { expect, test } from "@playwright/test";

test("home page loads without horizontal scroll", async ({ page }) => {
  const response = await page.goto("/");
  expect(response?.status()).toBe(200);
  const overflow = await page.evaluate(
    () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
  );
  expect(overflow).toBeLessThanOrEqual(0);
});
