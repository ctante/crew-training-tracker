import { chromium } from "playwright";

const base = process.env.MENU_CHECK_URL || "http://127.0.0.1:3260";
const password = process.env.APP_PASSWORD || "";
const evidence = [];

function note(message) {
  evidence.push(message);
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
  if (open !== "false" || mark !== "false") {
    throw new Error(`${name} stayed open after ${reason} (aria-expanded=${open}, disclosure=${mark})`);
  }
  note(`${reason}: ${name} closed. aria-expanded=${open}, disclosure=${mark}`);
}

async function main() {
  if (!password) throw new Error("APP_PASSWORD is missing.");
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage();
  await page.goto(`${base}/login`);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/schedule/, { timeout: 20000 });
  await page.goto(`${base}/reports?report=completion&type=crew`);
  await page.getByRole("heading", { name: "Completion" }).waitFor();

  await openMenu(page, "Restaurants");
  note(`Restaurants opened. disclosure=${await triangle(page, "Restaurants")}`);
  await page.locator(`[data-dropdown-panel="Restaurants"] input:not([disabled])`).first().click();
  await expectClosed(page, "Restaurants", "checkbox");

  await openMenu(page, "Restaurants");
  await page.locator(`[data-dropdown-panel="Restaurants"]`).getByRole("button", { name: "Select All" }).click();
  await expectClosed(page, "Restaurants", "Select All");

  await openMenu(page, "Restaurants");
  await page.getByRole("heading", { name: "Completion" }).click();
  await expectClosed(page, "Restaurants", "outside click");

  await openMenu(page, "Restaurants");
  await openMenu(page, "Status");
  await expectClosed(page, "Restaurants", "opening Status");
  if ((await expanded(page, "Status")) !== "true" || (await triangle(page, "Status")) !== "true") {
    throw new Error("Status did not stay open after Restaurants closed");
  }
  note(`Status stayed open alone. disclosure=${await triangle(page, "Status")}`);
  await page.keyboard.press("Escape");
  await expectClosed(page, "Status", "Escape");

  await browser.close();
  note("menu checks passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
