import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { expect, test } from "@playwright/test";

// Runs against the test copy (docs/TEST_PLAN.md): DATA_DIR points at it, and its test admin signs in.
const STORE = path.resolve(process.env.DATA_DIR ?? path.resolve(__dirname, "../../data"), "supervisor.json");
const USER = process.env.E2E_USER ?? "e2e-admin";
const PASSWORD = process.env.E2E_PASSWORD ?? "e2e-test-password-admin";
test.skip(!existsSync(STORE), "no imported supervisor data");

test.beforeEach(async ({ page }) => {
  const r = await page.request.post("/api/auth/login", { data: { username: USER, password: PASSWORD } });
  expect(r.ok(), "test account signs in").toBe(true);
});

test("supervisor dashboard shows every imported month", async ({ page }, info) => {
  const stored = JSON.parse(readFileSync(STORE, "utf8"));
  const span = `${stored.months[0]}–${stored.months.at(-1)} ${stored.year}`;
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));

  await page.goto("/supervisor");
  const dash = page.frameLocator('iframe[title="Supervisor Performance Dashboard"]');
  await expect(dash.locator("#loadState")).toHaveCount(0, { timeout: 15_000 });
  await expect(dash.locator("#subtitle")).toContainText(span);
  await expect(dash.locator("#updatedBadge")).toContainText("Data updated");
  await expect(dash.locator("#months").getByRole("button", { name: stored.months.at(-1), exact: true })).toBeVisible();
  expect(errors).toEqual([]);

  // The shell itself never scrolls sideways; wide tables scroll inside the dashboard.
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await page.screenshot({ path: `test-results/supervisor-${info.project.name}.png`, fullPage: false });
});

test("home button goes back to the Home page at every width", async ({ page }) => {
  await page.goto("/supervisor");
  await page.getByRole("link", { name: /home/i }).first().click();
  await expect(page).toHaveURL(/\/(#overview)?$/); // Home links land on the overview, past the landing intro (user's choice)
  // the overview card (the freshness row in the header also links to it)
  await expect(page.getByRole("link", { name: /^Supervisor Performance Jobsheets/ })).toBeVisible();
});

test("signed-out visitors are sent to the login page", async ({ browser }) => {
  const page = await (await browser.newContext()).newPage();
  await page.goto("/supervisor");
  await expect(page).toHaveURL(/\/login\?next=%2Fsupervisor/);
});
