import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

// Needs data imported with `npm run import:supervisor` (local data store, ADR-009).
const STORE = path.resolve(__dirname, "../../data/supervisor.json");
test.skip(!existsSync(STORE), "no imported supervisor data");

test("supervisor dashboard shows every imported month", async ({ page }, info) => {
  const stored = JSON.parse(readFileSync(STORE, "utf8"));
  const span = `${stored.months[0]}–${stored.months.at(-1)} ${stored.year}`;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/");
  await expect(page).toHaveURL(/\/supervisor$/);
  const dash = page.frameLocator('iframe[title="Supervisor Performance Dashboard"]');
  await expect(dash.locator("#loadState")).toHaveCount(0, { timeout: 15_000 });
  await expect(dash.locator("#subtitle")).toContainText(span);
  await expect(dash.locator("#updatedBadge")).toContainText("Data updated");
  await expect(dash.locator("#months").getByRole("button", { name: stored.months.at(-1), exact: true })).toBeVisible();
  await expect(dash.locator("#checks .note").first()).toBeVisible();
  expect(errors).toEqual([]);

  // The shell itself never scrolls sideways; wide tables scroll inside the dashboard.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `test-results/supervisor-${info.project.name}.png`, fullPage: false });
});

test("menu is reachable at every width", async ({ page }) => {
  await page.goto("/supervisor");
  const menuButton = page.locator("summary", { hasText: "Open menu" });
  if (await menuButton.isVisible()) await menuButton.click();
  await expect(page.getByRole("link", { name: "Supervisor Performance" }).locator("visible=true")).toHaveAttribute("aria-current", "page");
});
