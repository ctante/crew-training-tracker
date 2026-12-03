import { chromium } from "playwright";
import { execSync } from "node:child_process";

const base = process.env.MENU_CHECK_URL || "http://127.0.0.1:3260";
const password = process.env.APP_PASSWORD || "";

function note(message) {
  console.log(message);
}

async function expanded(page, name) {
  return page.locator(`[data-dropdown="${name}"] > button`).getAttribute("aria-expanded");
}

async function triangle(page, name) {
  return page.locator(`[data-dropdown="${name}"] .disclosure`).getAttribute("data-open");
}

async function openMenu(page, name) {
  const button = page.locator(`[data-dropdown="${name}"] > button`);
  if ((await button.getAttribute("aria-expanded")) !== "true") await button.click();
  await page.locator(`[data-dropdown-panel="${name}"]`).waitFor({ state: "visible" });
}

async function expectClosed(page, name, reason) {
  await page.locator(`[data-dropdown-panel="${name}"]`).waitFor({ state: "hidden" });
  const open = await expanded(page, name);
  const mark = await triangle(page, name);
  if (open !== "false" || mark !== "false") throw new Error(`${name} stayed open after ${reason} (aria-expanded=${open}, disclosure=${mark})`);
  note(`${reason}: ${name} closed. aria-expanded=${open}, disclosure=${mark}`);
}

async function expectOpen(page, name, reason) {
  await page.locator(`[data-dropdown-panel="${name}"]`).waitFor({ state: "visible" });
  const open = await expanded(page, name);
  const mark = await triangle(page, name);
  if (open !== "true" || mark !== "true") throw new Error(`${name} closed after ${reason} (aria-expanded=${open}, disclosure=${mark})`);
  note(`${reason}: ${name} stayed open. aria-expanded=${open}, disclosure=${mark}`);
}

async function main() {
  if (!password) throw new Error("APP_PASSWORD is missing.");
  const native = execSync("grep -RIn --include='*.tsx' --include='*.ts' '<select' src || true", { encoding: "utf8" }).trim();
  if (native) throw new Error(`Native select remains:\n${native}`);
  note("grep: no native select in src");

  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(`${base}/login`);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/schedule/, { timeout: 20000 });
  await page.goto(`${base}/reports?report=completion&type=crew`);
  await page.getByRole("heading", { name: "Completion" }).waitFor();

  await openMenu(page, "Restaurants");
  const boxes = page.locator(`[data-dropdown-panel="Restaurants"] input[type="checkbox"]:not([disabled])`);
  await boxes.nth(0).click();
  await expectOpen(page, "Restaurants", "first checkbox");
  if ((await boxes.count()) > 1) {
    await boxes.nth(1).click();
    await expectOpen(page, "Restaurants", "second checkbox");
  }
  await page.locator(`[data-dropdown-panel="Restaurants"]`).getByRole("button", { name: "Select All" }).click();
  await expectOpen(page, "Restaurants", "Select All");
  await page.locator(`[data-dropdown-panel="Restaurants"]`).getByRole("button", { name: "Clear All" }).click();
  await expectOpen(page, "Restaurants", "Clear All");

  await page.getByRole("heading", { name: "Completion" }).click();
  await expectClosed(page, "Restaurants", "outside click");

  await openMenu(page, "Restaurants");
  await page.keyboard.press("Escape");
  await expectClosed(page, "Restaurants", "Escape");

  await openMenu(page, "Restaurants");
  await openMenu(page, "Status");
  await expectClosed(page, "Restaurants", "opening Status");
  await expectOpen(page, "Status", "Status opened");

  await openMenu(page, "Path");
  await page.locator(`[data-dropdown-panel="Path"] [role="option"]`).nth(1).click();
  await expectClosed(page, "Path", "single pick");
  if (!(await page.locator(`[data-dropdown="Path"]`).innerText()).includes("Service")) {
    throw new Error("Path did not keep the chosen Service option");
  }
  note("single pick kept Service in the Path summary");

  await browser.close();
  note("menu checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
