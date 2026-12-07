import { chromium } from "playwright";

const base = process.env.MENU_CHECK_URL || "http://127.0.0.1:3260";
const password = process.env.APP_PASSWORD || "";

function note(message) {
  console.log(message);
}

async function main() {
  if (!password) throw new Error("APP_PASSWORD is missing.");
  const browser = await chromium.launch({ headless: true });
  const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
  page.on("dialog", (dialog) => dialog.accept());
  await page.goto(`${base}/login`);
  await page.locator("#password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.waitForURL(/\/schedule/, { timeout: 20000 });

  await page.goto(`${base}/development`);
  await page.getByRole("heading", { name: "Board" }).waitFor();
  await page.getByRole("button", { name: "Add Work" }).click();
  const form = page.locator("form").filter({ has: page.getByRole("heading", { name: "Add Work" }) });
  const name = form.locator('[data-dropdown="Name"] input[role="combobox"]');
  const hidden = form.locator('[data-dropdown="Name"] input[name="staffId"]');
  const restaurant = form.locator('[data-dropdown="Restaurant"] > button');

  if ((await name.inputValue()) !== "") throw new Error(`Empty name box showed ${JSON.stringify(await name.inputValue())}`);
  if ((await name.getAttribute("placeholder")) !== "—") throw new Error("Empty name box is missing the — placeholder.");
  await name.pressSequentially("Adr", { delay: 30 });
  await form.locator('[data-dropdown-panel="Name"]').waitFor({ state: "visible" });
  await page.keyboard.press("Enter");
  await form.locator('[data-dropdown-panel="Name"]').waitFor({ state: "hidden" });
  if ((await name.inputValue()) !== "Adrian Sample") throw new Error(`Enter did not pick Adrian Sample: ${await name.inputValue()}`);
  const pickedId = await hidden.inputValue();
  if (!pickedId) throw new Error("Enter did not store a person id.");
  if (!(await restaurant.innerText()).includes("05207")) throw new Error(`Restaurant was not set from the person: ${await restaurant.innerText()}`);
  if (!(await form.getByRole("heading", { name: "Add Work" }).isVisible())) throw new Error("Enter submitted the form.");
  note("Enter picks Adrian Sample from an empty box and does not submit");

  await name.pressSequentially("x", { delay: 30 });
  if ((await hidden.inputValue()) !== pickedId) throw new Error("Typing after a pick cleared the person.");
  note("typing after a pick keeps the person");

  await form.locator('[data-dropdown="Name"] button[aria-label="Clear"]').click();
  await name.pressSequentially("zzzz", { delay: 30 });
  await form.getByRole("heading", { name: "Add Work" }).click();
  await form.locator('[data-dropdown-panel="Name"]').waitFor({ state: "hidden" });
  if ((await name.inputValue()) !== "zzzz") throw new Error(`Outside click cleared the typed name: ${await name.inputValue()}`);
  await form.getByRole("button", { name: "Save Work" }).click();
  await form.getByRole("alert").waitFor();
  if ((await form.getByRole("alert").innerText()) !== "Pick a name from the list, or clear the name.") {
    throw new Error(`Unexpected save message: ${await form.getByRole("alert").innerText()}`);
  }
  if (page.url().includes("saved=work") || page.url().includes("saved=weeks")) throw new Error("Save stored work with no person.");
  if (!(await form.getByRole("heading", { name: "Add Work" }).isVisible())) throw new Error("Save left the form.");
  note("unmatched Add Work text stays and blocks Save");

  await name.focus();
  await page.keyboard.press("Escape");
  if ((await name.inputValue()) !== "") throw new Error(`Escape left the text as ${JSON.stringify(await name.inputValue())}`);
  note("Escape restores the empty pick");

  await name.pressSequentially("Adr", { delay: 30 });
  await form.locator('[data-dropdown-panel="Name"]').waitFor({ state: "visible" });
  await form.locator('[data-dropdown="Hours"] > button').click();
  await form.locator('[data-dropdown-panel="Name"]').waitFor({ state: "hidden" });
  await form.locator('[data-dropdown-panel="Hours"]').waitFor({ state: "visible" });
  note("opening Hours closes Name");
  await page.keyboard.press("Escape");

  await form.locator('[data-dropdown="Name"] button[aria-label="Clear"]').click();
  await name.pressSequentially("Adr", { delay: 30 });
  await page.keyboard.press("Enter");
  await form.locator('[data-dropdown="Hours"] > button').click();
  await form.locator('[data-dropdown-panel="Hours"]').getByRole("option", { name: "1", exact: true }).click();
  await form.locator('input[name="comments"]').fill("Combo Keep");
  await form.getByRole("button", { name: "Save Work" }).click();
  await page.getByText("Work saved for this date.").waitFor();
  await page.locator("section button").filter({ hasText: "05207" }).first().click();
  const entry = page.locator("li").filter({ hasText: "Combo Keep" }).first();
  await entry.getByRole("button", { name: "Edit" }).click();
  const trainer = page.locator('[data-dropdown="Trainer"] input[role="combobox"]');
  const trainerId = page.locator('[data-dropdown="Trainer"] input[name="staffId"]');
  const beforeEdit = await trainerId.inputValue();
  if (!beforeEdit) throw new Error("Edit opened without a trainer.");
  await trainer.focus();
  await trainer.pressSequentially("zzzz", { delay: 30 });
  if ((await trainer.inputValue()) !== "zzzz") throw new Error(`Typing did not replace the trainer name: ${await trainer.inputValue()}`);
  await page.getByRole("heading", { name: "Board" }).click();
  await page.locator('[data-dropdown-panel="Trainer"]').waitFor({ state: "hidden" });
  if ((await trainer.inputValue()) !== "zzzz") throw new Error(`Edit outside click cleared the typed name: ${await trainer.inputValue()}`);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  const editAlert = entry.getByRole("alert");
  await editAlert.waitFor();
  if ((await editAlert.innerText()) !== "Pick a name from the list, or clear the name.") {
    throw new Error(`Unexpected edit message: ${await editAlert.innerText()}`);
  }
  if (page.url().includes("saved=updated")) throw new Error("Edit Save stored a blank trainer.");
  if ((await trainerId.inputValue()) !== beforeEdit) throw new Error("Edit Save cleared the trainer.");
  note("unmatched Edit text stays and blocks Save");

  await page.goto(`${base}/admin/roster?store=05207`);
  await page.getByRole("button", { name: /05207/ }).click();
  const row = page.locator("li").filter({ hasText: "Adrian Sample" }).first();
  await row.getByRole("button", { name: "Remove" }).click();
  await page.getByText("Trainer removed. Past weeks stay.").waitFor();
  await page.locator('input[name="name"]').fill("Adrian Sample");
  const addPerson = page.locator("form").filter({ has: page.getByRole("button", { name: "Save person" }) });
  await addPerson.locator('[data-dropdown="Position"] > button').click();
  await addPerson.locator('[data-dropdown-panel="Position"]').getByRole("option", { name: "General Manager" }).click();
  await page.getByRole("button", { name: "Save person" }).click();
  await page.getByText("Restored.", { exact: true }).waitFor();
  await page.getByRole("button", { name: /05207/ }).click();
  const restored = page.locator("li").filter({ hasText: "Adrian Sample" }).first();
  if ((await restored.innerText()).includes("Removed")) throw new Error("Adrian Sample stayed removed.");
  note("re-adding a removed person restores them");

  await browser.close();
  note("name combo check passed");
}

main().catch((error) => {
  console.error(error);
  process.exit(1);
});
