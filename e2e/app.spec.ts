import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

async function onboard(page: Page, name = "Ada") {
  await page.goto("/app");
  await page.getByLabel("Name").fill(name);
  await page.getByRole("checkbox", { name: "I understand" }).check();
  await page.getByRole("button", { name: "Get started" }).click();
  await expect(page.getByRole("heading", { name, level: 1 })).toBeVisible();
}

async function openPreferences(page: Page) {
  await page.getByRole("link", { name: "Settings" }).first().click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expandSection(page, /Preferences/);
}

/** Settings cards are accordions on phones; open one if it's closed. */
async function expandSection(page: Page, name: RegExp) {
  const trigger = page.getByRole("button", { name });
  if ((await trigger.isVisible()) && (await trigger.getAttribute("aria-expanded")) === "false") await trigger.click();
}

async function openHomeSettings(page: Page) {
  await page.getByRole("link", { name: "Settings" }).first().click();
  await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  await expandSection(page, /Home screen/);
}

test.describe("feeding log", () => {
  test("one-tap preset, undo, and the 2-tap quick-add flow", async ({ page }) => {
    await onboard(page);
    await expect(page.getByText("No feedings yet")).toBeVisible();

    await page.getByRole("button", { name: "Log 3 oz" }).click();
    await expect(page.getByText("Logged 3 oz")).toBeVisible();
    await expect(page.getByRole("img", { name: "Last fed <1m ago" })).toBeVisible();

    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("No feedings yet")).toBeVisible();

    // FAB -> preset = 2 taps from anywhere
    await page.getByRole("button", { name: "Quick log" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "4 oz" }).click();
    await expect(page.getByText("Logged 4 oz")).toBeVisible();

    // Last-used amount is promoted to the primary preset on Home
    await expect(page.getByRole("button", { name: "Last 4 oz, log again" })).toBeVisible();

    // Log two more distinct amounts (5 oz, 6 oz) and verify the 3 latest appear on Home & Quick Log
    for (const val of ["5", "6"]) {
      await page.getByRole("button", { name: "Quick log" }).click();
      const dlg = page.getByRole("dialog");
      await dlg.getByLabel("Other amount").fill(val);
      await dlg.getByRole("button", { name: "Log feeding" }).click();
      await expect(page.getByText(`Logged ${val} oz`)).toBeVisible();
    }
    await expect(page.getByRole("button", { name: "Last 6 oz, log again" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Log 5 oz" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Log 4 oz" })).toBeVisible();

    await page.getByRole("button", { name: "Quick log" }).click();
    const dlg = page.getByRole("dialog");
    await expect(dlg.getByRole("button", { name: "Last 6 oz" })).toBeVisible();
    await expect(dlg.getByRole("button", { name: "5 oz" })).toBeVisible();
    await expect(dlg.getByRole("button", { name: "4 oz" })).toBeVisible();
    await page.keyboard.press("Escape");
  });

  test("custom amount in ml, backdated time, and editing from the log", async ({ page }) => {
    await onboard(page);
    await page.getByRole("button", { name: "Quick log" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name: "30 min ago" }).click();
    await sheet.getByLabel("Other amount").fill("100");
    await sheet.getByRole("radio", { name: "ml" }).click();
    await sheet.getByRole("button", { name: "Log feeding" }).click();
    await expect(page.getByText("Logged 100 ml")).toBeVisible();
    await expect(page.getByRole("img", { name: "Last fed 30m ago" })).toBeVisible();

    await page.getByRole("link", { name: "Log" }).first().click();
    await expect(page.getByText("100 ml").first()).toBeVisible();
    await page.getByRole("button", { name: "Edit" }).first().click();
    await page.getByRole("dialog").getByLabel("Amount").fill("120");
    await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("120 ml").first()).toBeVisible();
  });
});

test.describe("reminders", () => {
  test("feeding reminder fires, can be snoozed and dismissed", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-06-01T02:00:00") });
    await onboard(page);

    await page.getByRole("link", { name: "Reminders" }).first().click();
    await page.getByRole("switch", { name: "Next feeding reminder" }).click();
    await page.getByRole("link", { name: "Home" }).first().click();
    await page.getByRole("button", { name: "Log 3 oz" }).click();
    await expect(page.getByText(/Next feeding in/)).toBeVisible();

    await page.clock.fastForward("03:01:00");
    const alert = page.getByRole("alert").filter({ hasText: "Time to feed Ada" });
    await expect(alert).toBeVisible();

    await alert.getByRole("button", { name: "10 min" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Time to feed Ada" })).toHaveCount(0);

    await page.clock.fastForward("00:11:00");
    await expect(alert).toBeVisible();
    await alert.getByRole("button", { name: "Dismiss" }).click();
    await expect(page.getByRole("alert").filter({ hasText: "Time to feed Ada" })).toHaveCount(0);
  });

  test("closed-app alerts are clearly unavailable when the server has no push config", async ({ page }) => {
    await onboard(page);
    await page.getByRole("link", { name: "Reminders" }).first().click();
    await expect(page.getByRole("heading", { name: "Alerts when the app is closed" })).toBeVisible();
    await expect(page.getByText(/Not set up on this server/)).toBeVisible();
    await expect(page.getByRole("switch", { name: "Alerts when the app is closed" })).toHaveCount(0);
  });

  test("custom daily reminder is saved and listed", async ({ page }) => {
    await onboard(page);
    await page.getByRole("link", { name: "Reminders" }).first().click();
    await page.getByRole("button", { name: "Add reminder" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("radio", { name: "Vitamin" }).click();
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Vitamin", { exact: true }).first()).toBeVisible();
    await expect(page.getByText(/Daily · 09:00/)).toBeVisible();
  });
});

test.describe("growth", () => {
  test("add a measurement and see percentiles on the chart and history", async ({ page }) => {
    await onboard(page);
    await page.getByRole("link", { name: "Health" }).first().click();
    await page.getByRole("button", { name: "Add measurement" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Weight (lb)").fill("7");
    await sheet.getByLabel("Weight (oz)").fill("7");
    await sheet.getByLabel("Length (in)").fill("19.5");
    await sheet.getByLabel("Head (in)").fill("13.5");
    await sheet.getByRole("button", { name: "Save" }).click();

    await expect(page.getByRole("img", { name: /Growth chart/ })).toBeVisible();
    await expect(page.getByText(/\d+(st|nd|rd|th) percentile/).first()).toBeVisible();
    await expect(page.getByRole("region", { name: "Measurement history" }).getByText("7 lb 7 oz")).toBeVisible();
    await expect(page.getByText("Latest", { exact: true })).toHaveCount(1);

    // The chart is summarised for screen readers, and its numbers are available as a table.
    await expect(page.getByRole("img", { name: /Weight: 1 measurements\. Latest 7 lb 7 oz/ })).toBeVisible();
    await page.getByText("Show the numbers as a table").click();
    const table = page.getByRole("table", { name: /Weight measurements and WHO percentiles/ });
    await expect(table.getByRole("columnheader", { name: "Percentile" })).toBeVisible();
    await expect(table.getByRole("cell", { name: "7 lb 7 oz" })).toBeVisible();
    await page.getByRole("radio", { name: "Length" }).click();
    await expect(page.getByRole("table", { name: /Length measurements/ }).getByRole("cell", { name: "19.5 in" })).toBeVisible();
    await page.waitForTimeout(300);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `growth table: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
  });
});

test.describe("backup", () => {
  test.skip(({ isMobile }) => isMobile, "mobile uses the native share sheet");

  test("export JSON, then merge-import is idempotent and replace restores", async ({ page }) => {
    page.on("dialog", (d) => d.accept());
    await onboard(page);
    await page.getByRole("button", { name: "Log 3 oz" }).click();
    await page.getByRole("link", { name: "Settings" }).first().click();

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      page.getByRole("button", { name: "Export backup (JSON)" }).click(),
    ]);
    const path = await download.path();
    const { readFile } = await import("node:fs/promises");
    const text = await readFile(path, "utf8");
    const parsed = JSON.parse(text);
    expect(parsed.app).toBe("mybaby");
    expect(parsed.data.feedings).toHaveLength(1);
    await expect(page.getByText(/Last backup:/)).toBeVisible();

    const file = { name: "backup.json", mimeType: "application/json", buffer: Buffer.from(text) };
    await page.locator('input[type="file"]').setInputFiles(file);
    await expect(page.getByText(/0 added, 0 updated, \d+ unchanged/)).toBeVisible();

    await page.getByRole("radio", { name: "Replace all" }).click();
    await page.locator('input[type="file"]').setInputFiles(file);
    await expect(page.getByText(/Imported: \d+ added/)).toBeVisible();

    await page.locator('input[type="file"]').setInputFiles({ name: "bad.json", mimeType: "application/json", buffer: Buffer.from("nope") });
    await expect(page.getByText("That file isn't a valid backup.")).toBeVisible();
  });

  test("encrypted backup rejects wrong passphrase and unlocks with the right one", async ({ page }) => {
    await onboard(page);
    await page.getByRole("button", { name: "Log 3 oz" }).click();
    await page.getByRole("link", { name: "Settings" }).first().click();

    await page.getByRole("button", { name: "Export encrypted backup" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Passphrase", { exact: true }).fill("my-secret-pass");
    await sheet.getByLabel("Confirm passphrase", { exact: true }).fill("my-secret-pass");

    const [download] = await Promise.all([
      page.waitForEvent("download"),
      sheet.getByRole("button", { name: "Export encrypted backup" }).click(),
    ]);
    const path = await download.path();
    const { readFile } = await import("node:fs/promises");
    const encText = await readFile(path, "utf8");
    expect(encText).not.toContain("Ada");
    expect(JSON.parse(encText).encrypted).toBe(true);
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Importing the encrypted file prompts for the passphrase.
    const file = { name: "backup.enc.json", mimeType: "application/json", buffer: Buffer.from(encText) };
    await page.locator('input[type="file"]').setInputFiles(file);
    const unlockSheet = page.getByRole("dialog");
    await expect(unlockSheet.getByRole("heading", { name: "Unlock encrypted backup" })).toBeVisible();

    await unlockSheet.getByLabel("Passphrase", { exact: true }).fill("wrong-pass");
    await unlockSheet.getByRole("button", { name: "Unlock and import" }).click();
    await expect(unlockSheet.getByText("Wrong passphrase or corrupted file.")).toBeVisible();

    await unlockSheet.getByLabel("Passphrase", { exact: true }).fill("my-secret-pass");
    await unlockSheet.getByRole("button", { name: "Unlock and import" }).click();
    await expect(page.getByText(/0 added, 0 updated, \d+ unchanged/)).toBeVisible();
  });
});

test.describe("personality", () => {
  test.use({ colorScheme: "light" });

  test("home greets the baby and shows an encouraging summary", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-06-01T02:30:00") });
    await onboard(page);
    await expect(page.getByText("Up late? You've got this")).toBeVisible();
    await page.getByRole("button", { name: "Log 3 oz" }).click();
    await expect(page.getByText("On track")).toBeVisible();
    // The daily summary lives on Log only.
    await expect(page.getByText("Feed #1 done today. Nice and steady.")).toHaveCount(0);
    await page.getByRole("link", { name: "Log" }).first().click();
    await expect(page.getByText("Feed #1 done today. Nice and steady.")).toBeVisible();
  });

  test("a second baby gets an avatar and can be switched to", async ({ page }) => {
    await onboard(page);
    await page.getByRole("link", { name: "Settings" }).first().click();
    await page.getByRole("button", { name: "Add baby" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Name").fill("Bo");
    await sheet.getByRole("radio", { name: "🦊" }).click();
    await sheet.getByRole("button", { name: "Save" }).click();

    const switcher = page.getByRole("radiogroup", { name: "Switch baby" });
    await expect(switcher.getByRole("radio", { name: "Bo" })).toBeVisible();
    await switcher.getByRole("radio", { name: "Bo" }).click();
    await page.getByRole("link", { name: "Home" }).first().click();
    await expect(page.getByRole("heading", { name: "Bo", level: 1 })).toBeVisible();
    await expect(page.locator("main").getByText("🦊")).toBeVisible();
  });

  test("optional Night theme after 9 PM while theme is Auto", async ({ page }) => {
    await page.clock.install({ time: new Date("2026-06-01T23:15:00") });
    await onboard(page);
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-theme", "light");
    await openPreferences(page);
    await page.getByRole("switch", { name: /Switch to the Night theme/ }).click();
    await expect(html).toHaveAttribute("data-theme", "night");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "night");
  });
});

test.describe("light/dark toggle", () => {
  test.use({ colorScheme: "light" });

  test("landing page toggle switches and persists", async ({ page }) => {
    await page.goto("/");
    const html = page.locator("html");
    await expect(html).toHaveAttribute("data-theme", "light");
    await page.getByRole("button", { name: "Switch to dark mode" }).click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await page.reload();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await page.getByRole("button", { name: "Switch to light mode" }).click();
    await expect(html).toHaveAttribute("data-theme", "light");
  });

  test("landing page interactive preview, EN/ES switch and WCAG A/AA", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "3 oz", exact: true }).click();
    await expect(page.getByText("Logged 3 oz")).toBeVisible();
    await page.getByRole("button", { name: "Sleep", exact: true }).click();
    await expect(page.getByRole("button", { name: "Wake up", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Wet", exact: true }).click();
    await expect(page.getByText("Diaper logged")).toBeVisible();
    await expect(page.getByText("Synced to your partner's phone")).toBeVisible();

    // Sharing card and FAQ describe the optional encrypted partner sharing.
    await expect(page.getByRole("heading", { name: "Share with your partner", level: 3 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Feed, diaper & nap at a glance" })).toBeVisible();
    await page.getByText("Is my data really private?").click();
    await expect(page.getByText(/encrypted on your phone before they leave it/)).toBeVisible();

    await page.getByRole("radio", { name: "Español", exact: true }).click();
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
    await expect(page.getByRole("link", { name: /Abrir MyBabyLog/ }).first()).toBeVisible();
    await expect(page.getByRole("heading", { name: "Comparte con tu pareja", level: 3 })).toBeVisible();

    for (const mode of ["light", "dark"] as const) {
      if (mode === "dark") await page.getByRole("button", { name: "Cambiar a modo oscuro" }).click();
      await page.waitForTimeout(200);
      const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(results.violations.map((v) => `landing ${mode}: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
    }

    // The phone preview has its own themes; check the red-shifted Night one too.
    await page.getByRole("radio", { name: "Noche", exact: true }).click();
    await page.waitForTimeout(400);
    const night = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(night.violations.map((v) => `landing preview night: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
  });

  test("in-app toggle persists across reloads and matches Settings", async ({ page }) => {
    await onboard(page);
    const html = page.locator("html");
    await page.getByRole("button", { name: "Switch to dark mode" }).click();
    await expect(html).toHaveAttribute("data-theme", "dark");
    await page.waitForTimeout(400); // let the setting finish writing to IndexedDB before reloading
    await page.reload();
    await expect(page.getByRole("heading", { name: "Ada", level: 1 })).toBeVisible();
    await expect(html).toHaveAttribute("data-theme", "dark");

    await openPreferences(page);
    await expect(page.getByRole("radio", { name: "Dark", exact: true })).toHaveAttribute("aria-checked", "true");

    await page.getByRole("button", { name: "Switch to light mode" }).click();
    await expect(html).toHaveAttribute("data-theme", "light");
    await expect(page.getByRole("radio", { name: "Light", exact: true })).toHaveAttribute("aria-checked", "true");
  });
});

test.describe("vaccines", () => {
  test.use({ colorScheme: "light" });

  async function openVaccines(page: Page) {
    await page.getByRole("link", { name: "Health" }).first().click();
    await page.getByRole("link", { name: "Vaccines" }).first().click();
  }

  test("choose a schedule, record doses, and keep the details", async ({ page }) => {
    await onboard(page);
    await openVaccines(page);
    await expect(page.getByRole("heading", { name: /Which vaccine schedule should we follow for Ada/ })).toBeVisible();
    await expect(page.getByText(/For information only/).first()).toBeVisible();

    await page.getByRole("button", { name: "Use this schedule" }).first().click();
    await expect(page.getByText("Hepatitis B #1", { exact: true })).toBeVisible();
    await expect(page.getByText("Doses due now: 1")).toBeVisible();

    await page.getByRole("button", { name: "Mark Hepatitis B #1 as given today" }).click();
    await expect(page.getByText("Vaccine saved")).toBeVisible();
    await expect(page.getByText("All caught up. Nice work.")).toBeVisible();
    await expect(page.getByText("1 of 1 recommended doses given so far")).toBeVisible();

    // Details: lot number and clinic are saved and shown again.
    await page.getByRole("button", { name: "Edit Hepatitis B #1" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Lot number").fill("L123");
    await sheet.getByLabel("Clinic or provider").fill("City Pediatrics");
    await sheet.getByRole("button", { name: "Save" }).click();
    await page.getByRole("button", { name: "Edit Hepatitis B #1" }).click();
    await expect(page.getByRole("dialog").getByLabel("Lot number")).toHaveValue("L123");
    await page.getByRole("dialog").getByRole("button", { name: "Mark as not given" }).click();
    await expect(page.getByText("Doses due now: 1")).toBeVisible();
  });

  test("add another vaccine, skip a dose, and switch schedule keeping what was given", async ({ page }) => {
    await onboard(page);
    await openVaccines(page);
    await page.getByRole("button", { name: "Use this schedule" }).first().click();
    await page.getByRole("button", { name: "Mark Hepatitis B #1 as given today" }).click();

    await page.getByRole("button", { name: "Add other vaccine" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByLabel("Vaccine name").fill("BCG");
    await sheet.getByRole("button", { name: "Save" }).click();
    await expect(page.getByRole("heading", { name: "Other vaccines" })).toBeVisible();
    await expect(page.getByText("BCG", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Change schedule" }).click();
    await page.getByRole("button", { name: "Use this schedule" }).nth(1).click(); // Spain
    await expect(page.getByText("Hexavalent (6-in-1) #1", { exact: true })).toBeVisible();
    await expect(page.getByText("Hepatitis B #1", { exact: true })).toBeVisible(); // the given dose was kept
    await expect(page.getByText("BCG", { exact: true })).toBeVisible();
  });

  test("visit reminders appear on the Reminders page when switched on", async ({ page }) => {
    await onboard(page);
    await openVaccines(page);
    await page.getByRole("button", { name: "Use this schedule" }).first().click();
    await page.getByRole("switch", { name: "Vaccine visit reminders" }).click();
    await page.waitForTimeout(1500);
    await page.getByRole("link", { name: "Reminders" }).first().click();
    await expect(page.getByText(/Vaccines on .*Hepatitis B #1/).first()).toBeVisible();
  });

  test("vaccine record in Spanish", async ({ page }) => {
    await onboard(page);
    await openPreferences(page);
    await page.getByRole("radio", { name: "Español" }).click();
    await page.getByRole("link", { name: "Salud" }).first().click();
    await page.getByRole("link", { name: "Vacunas" }).first().click();
    await page.getByRole("button", { name: "Usar este calendario" }).nth(1).click();
    await expect(page.getByText("Hexavalente (6 en 1) #1")).toBeVisible();
    await expect(page.getByText(/Solo informativo/).first()).toBeVisible();
  });
});

test.describe("timers", () => {
  test.use({ colorScheme: "light" });

  test("sleep timer survives reload and logs to history", async ({ page }) => {
    await onboard(page);
    await page.getByRole("button", { name: "Sleep", exact: true }).click();
    await expect(page.getByText("Sleeping", { exact: true })).toBeVisible();

    await page.reload();
    await expect(page.getByText("Sleeping", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Wake up" }).click();
    await expect(page.getByText(/Sleep logged:/)).toBeVisible();

    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await expect(page.getByText(/Sleep · /)).toBeVisible();
  });

  test("breast and pump timers save entries and pump does not count as a baby feeding", async ({ page }) => {
    await onboard(page);

    // Breast timer: start left, switch right, save.
    await page.getByRole("button", { name: "Breast", exact: true }).click();
    await page.getByRole("button", { name: /Right/ }).click();
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText(/Breastfeeding logged:/)).toBeVisible();

    // Pump timer: start, enter amount, save.
    await page.getByRole("button", { name: "Pump", exact: true }).click();
    await page.getByLabel("Amount pumped (optional)").fill("4");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(page.getByText("Pumping session logged")).toBeVisible();

    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await expect(page.getByText(/Breast \(/).first()).toBeVisible();
    await expect(page.getByText(/Pump \(L\+R\) · 4 oz/).first()).toBeVisible();
  });
});

test.describe("medications", () => {
  test.use({ colorScheme: "light" });

  test("log a dose, repeat with one tap, edit, and see it in Log", async ({ page }) => {
    await onboard(page);
    await page.getByRole("link", { name: "Health" }).first().click();
    await page.getByRole("link", { name: "Meds" }).first().click();
    await expect(page.getByRole("heading", { name: "Medications", level: 1 })).toBeVisible();

    await page.getByRole("button", { name: "Log dose" }).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name: "Vitamin D" }).click();
    await sheet.getByLabel("Dose").fill("400");
    await sheet.getByLabel("Unit").selectOption("IU");
    await sheet.getByRole("button", { name: "Save" }).click();

    await expect(page.getByText("Dose logged")).toBeVisible();
    await expect(page.getByText("Vitamin D · 400 IU")).toBeVisible();

    // One-tap repeat from Recent medicines
    await page.getByRole("button", { name: /Give Vitamin D/ }).click();
    await expect(page.getByText("2 today")).toBeVisible();

    // Appears in the chronological Log, without "Load 2 more weeks" since no older entries exist.
    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await expect(page.getByText("Vitamin D · 400 IU").first()).toBeVisible();
    await expect(page.getByRole("button", { name: "Load 2 more weeks" })).toHaveCount(0);
  });

  test("daily Vitamin D in Daily care logs a dose; the strip and reminder are in its details", async ({ page }) => {
    await onboard(page);
    const card = page.getByRole("region", { name: "Daily care" });
    await expect(card.getByText("Daily Vitamin D")).toBeVisible();
    await card.getByRole("button", { name: "Give 400 IU" }).click();
    await expect(page.getByText("Vitamin D logged (400 IU)")).toBeVisible();
    await expect(card.getByRole("button", { name: "Done today · Undo" })).toBeVisible();

    await card.getByRole("button", { name: "Daily Vitamin D: details" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText("1 of 7 days")).toBeVisible();
    await sheet.getByRole("switch", { name: "Daily 9:00 AM reminder" }).click();
    await sheet.getByRole("button", { name: "Close" }).click();
    await page.getByRole("link", { name: "Reminders" }).first().click();
    await expect(page.getByText("Vitamin D for Ada")).toBeVisible();
  });
});

test.describe("doctor visits", () => {
  test.use({ colorScheme: "light" });

  test("add a visit with questions, check one off inline, and save notes", async ({ page }) => {
    await onboard(page);
    await page.getByRole("link", { name: "Health" }).first().click();
    await page.getByRole("link", { name: "Visits" }).first().click();
    await expect(page.getByRole("heading", { name: "Doctor visits", level: 1 })).toBeVisible();

    await page.getByRole("button", { name: "Add visit" }).first().click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("button", { name: "Well-child checkup" }).click();
    await sheet.getByLabel("Doctor or clinic").fill("City Pediatrics");
    await sheet.getByLabel("Questions to ask").fill("When to start tummy time?");
    await sheet.getByRole("button", { name: "Add", exact: true }).click();
    await sheet.getByLabel("Doctor's notes & advice").fill("All looks great.");
    await sheet.getByRole("button", { name: "Save" }).click();

    await expect(page.getByText("Visit saved")).toBeVisible();
    await expect(sheet).toBeHidden();
    await expect(page.getByText("Well-child checkup")).toBeVisible();
    await expect(page.getByText("0 of 1 asked")).toBeVisible();

    const qBox = page.getByRole("checkbox", { name: "When to start tummy time?" });
    await qBox.click();
    await expect(qBox).toBeChecked();
    await expect(page.getByText("1 of 1 asked")).toBeVisible();

    // Swiping down on the modal handle closes the sheet.
    await page.getByRole("button", { name: "Add visit" }).first().click();
    const dialog = page.getByRole("dialog");
    await expect(dialog).toBeVisible();
    await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
    const box = await dialog.boundingBox();
    expect(box).not.toBeNull();
    if (box) {
      const startX = box.x + box.width / 2;
      const startY = box.y + 18;
      await page.mouse.move(startX, startY);
      await page.mouse.down();
      await page.mouse.move(startX, startY + 140, { steps: 8 });
      await page.mouse.up();
    }
    await expect(dialog).toHaveCount(0);

    // Open Pediatrician PDF report and verify sections + toggles
    await page.getByRole("link", { name: "Pediatrician PDF" }).click();
    await expect(page.getByRole("heading", { name: "Pediatrician report", level: 1 })).toBeVisible();
    await expect(page.getByText("Well-child checkup")).toBeVisible();
    await expect(page.getByText("When to start tummy time?")).toBeVisible();

    await page.getByRole("checkbox", { name: "Doctor visits & questions" }).uncheck();
    await expect(page.getByText("When to start tummy time?")).toHaveCount(0);
  });
});

test.describe("milestones, blood group, and bottle-only preference", () => {
  test.use({ colorScheme: "light" });

  test("blood group in onboarding appears in Settings and Report, and breast/pump toggle hides nursing controls", async ({ page }) => {
    await page.goto("/app");
    await page.getByLabel("Name").fill("Ada");
    await page.getByLabel("Blood group (optional)").selectOption("O+");
    await page.getByRole("checkbox", { name: "I understand" }).check();
    await page.getByRole("button", { name: "Get started" }).click();
    await expect(page.getByRole("heading", { name: "Ada", level: 1 })).toBeVisible();

    // Disable breast & pump options in Settings
    await openPreferences(page);
    await expect(page.getByText("O+", { exact: true })).toBeVisible();
    await page.getByRole("switch", { name: "Show breastfeeding & pump options" }).click();

    await page.getByRole("link", { name: "Home" }).first().click();
    await expect(page.getByRole("button", { name: "Sleep", exact: true })).toBeVisible();
    await expect(page.getByRole("button", { name: "Breast", exact: true })).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Pump", exact: true })).toHaveCount(0);

    // Quick log Feeding tab omits Breast/Pump switcher
    await page.getByRole("button", { name: "Quick log" }).click();
    await expect(page.getByRole("radio", { name: "Breast", exact: true })).toHaveCount(0);
    await page.keyboard.press("Escape");

    // Milestones checklist: check one off and see it in Pediatrician report along with blood group
    await page.getByRole("link", { name: "Health" }).first().click();
    await page.getByRole("link", { name: "Milestones" }).first().click();
    await expect(page.getByRole("heading", { name: "Milestones", level: 1 })).toBeVisible();
    await page.getByRole("checkbox", { name: "Looks at your face" }).click();
    await expect(page.getByText("1 of 11 milestones checked")).toBeVisible();

    await page.goto("/app/report");
    await expect(page.getByText("O+", { exact: true })).toBeVisible();
    await expect(page.getByText("Looks at your face")).toBeVisible();
  });
});

test.describe("home trackers", () => {
  test.use({ colorScheme: "light" });

  test("timers can be hidden from Home; a running timer still shows until it's stopped", async ({ page }) => {
    await onboard(page);
    const timers = page.getByRole("region", { name: "Timers" });
    await expect(timers.getByRole("button", { name: "Breast", exact: true })).toBeVisible();
    await page.getByRole("button", { name: "Sleep", exact: true }).click();
    await expect(timers.getByText("Sleeping")).toBeVisible();

    await openPreferences(page);
    await expect(page.getByText("Turn off for bottle-only feeding to hide breast and pump timers and log tabs.")).toBeVisible();
    await expandSection(page, /Home screen/);
    await page.getByRole("switch", { name: "Show timers on Home" }).click();
    await expect(page.getByText("Turn off for bottle-only feeding to hide breast and pump in Quick log.")).toBeVisible();

    await page.getByRole("link", { name: "Home" }).first().click();
    await expect(timers.getByText("Sleeping")).toBeVisible();
    await expect(timers.getByRole("button", { name: "Breast", exact: true })).toHaveCount(0);
    await expect(timers.getByRole("button", { name: "Pump", exact: true })).toHaveCount(0);
    await timers.getByRole("button", { name: "Wake up" }).click();
    await expect(timers).toHaveCount(0);
    await expect(page.getByRole("button", { name: "Sleep", exact: true })).toHaveCount(0);

    // Quick log still offers every feeding type and sleep.
    await page.getByRole("button", { name: "Quick log" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("radio", { name: "Sleep", exact: true })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.reload();
    await expect(page.getByRole("region", { name: "At a glance" })).toBeVisible();
    await expect(page.getByRole("region", { name: "Timers" })).toHaveCount(0);
  });

  test("accordions grow open smoothly", async ({ page }) => {
    await onboard(page);
    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await page.getByRole("button", { name: /Search & filter/ }).click();
    const panel = page.locator(".animate-expand").first();
    await expect(panel).toBeVisible();
    expect(await panel.evaluate((el) => getComputedStyle(el).animationName)).toBe("expand");
    await expect(page.getByLabel("Search")).toBeVisible();
  });

  test("pick one to three trackers; the hero adapts and each tracks its own entries", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await onboard(page);
    await page.getByRole("button", { name: "Log 3 oz" }).click();
    await expect(page.getByRole("img", { name: /Last fed/ })).toBeVisible();
    await expect(page.getByRole("img", { name: /Last diaper change|Awake for|Sleeping for/ })).toHaveCount(0);

    await page.getByRole("button", { name: "Customize trackers" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("switch", { name: "Diaper" }).click();
    await sheet.getByRole("switch", { name: "Nap" }).click();
    await sheet.getByRole("button", { name: "Close" }).click();

    await page.getByRole("button", { name: "Wet", exact: true }).click();
    await page.getByRole("button", { name: "Sleep", exact: true }).click();
    const feed = page.getByRole("img", { name: /Last fed/ });
    const diaper = page.getByRole("img", { name: /Last diaper change/ });
    const nap = page.getByRole("img", { name: /Sleeping for/ });
    await expect(diaper).toBeVisible();
    await expect(nap).toBeVisible();

    // Three trackers share one row, side by side, inside the phone width.
    const three = await Promise.all([feed, diaper, nap].map((r) => r.boundingBox()));
    const [a, b, c] = three.map((box) => box!);
    expect(Math.abs(a.y - b.y)).toBeLessThan(2);
    expect(Math.abs(b.y - c.y)).toBeLessThan(2);
    expect(a.x + a.width).toBeLessThanOrEqual(b.x);
    expect(b.x + b.width).toBeLessThanOrEqual(c.x);
    expect(c.x + c.width).toBeLessThanOrEqual(360);
    expect(a.width).toBeGreaterThanOrEqual(80);

    // Waking up flips the nap tracker to awake time.
    await page.getByRole("button", { name: "Wake up" }).click();
    await expect(page.getByRole("img", { name: /Awake for/ })).toBeVisible();

    // Two trackers get larger rings.
    await page.getByRole("button", { name: "Customize trackers" }).click();
    await sheet.getByRole("switch", { name: "Nap" }).click();
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("img", { name: /Awake for/ })).toHaveCount(0);
    const two = (await feed.boundingBox())!;
    expect(two.width).toBeGreaterThan(a.width);

    // The last tracker cannot be turned off.
    await page.getByRole("button", { name: "Customize trackers" }).click();
    await sheet.getByRole("switch", { name: "Diaper" }).click();
    await expect(sheet.getByRole("switch", { name: "Feed" })).toBeChecked();
    await expect(sheet.getByRole("switch", { name: "Feed" })).toBeDisabled();
    await sheet.getByRole("button", { name: "Close" }).click();
    await expect(page.getByRole("img", { name: /Last diaper change/ })).toHaveCount(0);
    await expect(feed).toBeVisible();
  });

  test("compact layout shows the same facts in slim rows and is remembered", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await onboard(page);
    await page.getByRole("button", { name: "Log 3 oz" }).click();
    await page.getByRole("button", { name: "Customize trackers" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("switch", { name: "Diaper" }).click();
    await sheet.getByRole("switch", { name: "Nap" }).click();
    const ringsHeight = (await page.getByRole("region", { name: "At a glance" }).boundingBox())!.height;
    await sheet.getByRole("radio", { name: "Compact" }).click();
    await sheet.getByRole("button", { name: "Close" }).click();

    const hero = page.getByRole("region", { name: "At a glance" });
    await expect(hero.getByRole("img")).toHaveCount(0);
    await expect(hero.getByRole("listitem")).toHaveCount(3);
    await expect(hero.getByRole("listitem").first()).toContainText("Feed");
    await expect(hero.getByRole("listitem").first()).toContainText("On track");
    await expect(hero.getByRole("listitem").first()).toContainText("3 oz");
    await expect(hero.getByText("No changes yet")).toBeVisible();
    expect((await hero.boundingBox())!.height).toBeLessThan(ringsHeight);

    await page.reload();
    await expect(page.getByRole("region", { name: "At a glance" }).getByRole("listitem")).toHaveCount(3);
    await openHomeSettings(page);
    await expect(page.getByRole("radio", { name: "Compact" })).toHaveAttribute("aria-checked", "true");
  });
});

/** Writes a note-only feeding `daysAgo` days back straight into IndexedDB; returns that local date as yyyy-MM-dd. */
async function seedOldFeeding(page: Page, daysAgo: number, note: string): Promise<string> {
  return page.evaluate(
    async ([days, text]) => {
      const db = await new Promise<IDBDatabase>((res) => {
        const r = indexedDB.open("mybaby");
        r.onsuccess = () => res(r.result);
      });
      const babies = await new Promise<{ id: string }[]>((res) => {
        const r = db.transaction("babies").objectStore("babies").getAll();
        r.onsuccess = () => res(r.result as { id: string }[]);
      });
      const at = Date.now() - Number(days) * 86_400_000;
      const row = {
        id: `OLD-${text}`,
        babyId: babies[0].id,
        kind: "bottle",
        at,
        tz: Intl.DateTimeFormat().resolvedOptions().timeZone,
        amountMl: 100,
        enteredUnit: "ml",
        note: text,
        createdAt: at,
        updatedAt: at,
      };
      await new Promise<void>((res) => {
        const tx = db.transaction("feedings", "readwrite");
        tx.objectStore("feedings").put(row);
        tx.oncomplete = () => res();
      });
      db.close();
      const d = new Date(at);
      return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    },
    [daysAgo, note] as const,
  );
}

test.describe("quick wins: diaper details, solids, search, summary, trends, shortcuts", () => {
  test.use({ colorScheme: "light" });

  test("diaper details can be logged, edited from the Log and found by search", async ({ page }) => {
    await onboard(page);
    await page.getByRole("button", { name: "Quick log" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("radio", { name: "Diaper", exact: true }).click();
    await sheet.getByRole("button", { name: "More details" }).click();
    await sheet.getByRole("button", { name: "Green", exact: true }).click();
    await sheet.getByRole("button", { name: "Runny", exact: true }).click();
    await sheet.getByRole("button", { name: "Dirty", exact: true }).click();

    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await expect(page.getByText("Green · Runny")).toBeVisible();

    await page.getByRole("button", { name: "Edit" }).first().click();
    const edit = page.getByRole("dialog");
    await expect(edit.getByRole("heading", { name: "Edit diaper" })).toBeVisible();
    await edit.getByRole("switch", { name: "Diaper rash" }).click();
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Green · Runny · Diaper rash")).toBeVisible();

    await page.getByRole("button", { name: /Search & filter/ }).click();
    await page.getByLabel("Search entries").fill("rash");
    await expect(page.getByText("Green · Runny · Diaper rash")).toBeVisible();
    await page.getByLabel("Search entries").fill("zzz");
    await expect(page.getByText("No entries match.")).toBeVisible();
    await page.getByRole("button", { name: "Clear search and filters" }).click();
    await expect(page.getByText("Green · Runny · Diaper rash")).toBeVisible();
  });

  test("solid foods are logged with a reaction and show up in the Log and the Foods page", async ({ page }) => {
    await onboard(page);
    await page.getByRole("button", { name: "Quick log" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("radio", { name: "Solids", exact: true }).click();
    await sheet.getByLabel("Food").fill("Peanut butter");
    await expect(sheet.getByText("First time trying this food.")).toBeVisible();
    await sheet.getByRole("radio", { name: "Mild", exact: true }).click();
    await sheet.getByRole("button", { name: "Log food" }).click();
    await expect(page.getByText("Logged Peanut butter")).toBeVisible();

    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await expect(page.getByText("Solids · Peanut butter")).toBeVisible();

    await page.getByRole("link", { name: "Health" }).first().click();
    await page.getByRole("link", { name: "Foods", exact: true }).first().click();
    await expect(page.getByRole("heading", { name: "Foods", level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Common allergens" })).toBeVisible();
    await expect(page.getByText(/First eaten/).first()).toBeVisible();
    await expect(page.getByText("Reaction: Mild").first()).toBeVisible();
    await expect(page.getByText("Peanut butter", { exact: true })).toBeVisible();
  });

  test("find an older day by date and filter by type", async ({ page }) => {
    await onboard(page);
    await page.getByRole("button", { name: "Log 3 oz" }).click();
    const date = await seedOldFeeding(page, 20, "old-feed-note");
    await page.reload();
    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await expect(page.getByText("old-feed-note")).toHaveCount(0);

    await page.getByRole("button", { name: /Search & filter/ }).click();
    await page.getByLabel("Go to date").fill(date);
    await expect(page.getByText("old-feed-note")).toBeVisible();

    await page.getByRole("button", { name: "Clear search and filters" }).click();
    await page.getByLabel("Show", { exact: true }).selectOption("diaper");
    await expect(page.getByText("No entries match.")).toBeVisible();
  });

  test("share today's summary uses the share sheet with a readable recap", async ({ page }) => {
    await page.addInitScript(() => {
      (navigator as unknown as { share: (d: unknown) => Promise<void> }).share = (data) => {
        (window as unknown as { __shared: unknown }).__shared = data;
        return Promise.resolve();
      };
    });
    await onboard(page);
    await page.getByRole("button", { name: "Log 3 oz" }).click();
    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await page.getByRole("button", { name: "Share summary" }).click();
    const shared = await page.evaluate(() => (window as unknown as { __shared: { text: string } }).__shared.text);
    expect(shared).toContain("Ada ·");
    expect(shared).toContain("Milk feeds: 1");
    expect(shared).toContain("Logged with MyBabyLog");
  });

  test("trends switch between metrics and ranges", async ({ page }) => {
    await onboard(page);
    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await expect(page.getByRole("img", { name: "Milk per day, last 7 days" })).toBeVisible();
    await page.getByRole("radio", { name: "Diapers", exact: true }).click();
    await page.getByRole("radio", { name: "30 days", exact: true }).click();
    await expect(page.getByRole("img", { name: "Diapers per day, last 30 days" })).toBeVisible();
    await page.getByRole("radio", { name: "Sleep", exact: true }).click();
    await expect(page.getByRole("img", { name: "Sleep per day, last 30 days" })).toBeVisible();
  });

  test("breast timer suggests the other side after a left-side session", async ({ page }) => {
    await onboard(page);
    await page.getByRole("button", { name: "Quick log" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("radio", { name: "Breast", exact: true }).click();
    await sheet.getByRole("radio", { name: "Left", exact: true }).click();
    await sheet.getByRole("button", { name: "Save", exact: true }).click();
    await expect(sheet).toBeHidden();
    await expect(page.getByText("Next breastfeed: start on Right (last: Left)")).toBeVisible();
  });

  test("Settings documents the Siri Shortcut and home-screen links", async ({ page }) => {
    await onboard(page);
    await page.getByRole("link", { name: "Settings" }).first().click();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    const trigger = page.getByRole("button", { name: /Shortcuts/ });
    if ((await trigger.isVisible()) && (await trigger.getAttribute("aria-expanded")) === "false") await trigger.click();
    await expect(page.getByText(/\/app\?quick=feed$/)).toBeVisible();
    await expect(page.getByText(/\/app\?quick=solid$/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Copy link: Log a diaper" })).toBeVisible();
    await expect(page.getByText("iPhone: Siri and Shortcuts")).toBeVisible();
  });
});

test.describe("baths", () => {
  test.use({ colorScheme: "light" });

  test("one tap in Daily care logs a bath (a sponge bath for a newborn), with undo; details live in a sheet", async ({ page }) => {
    await onboard(page);
    const card = page.getByRole("region", { name: "Daily care" });
    await expect(card.getByText("No baths logged yet")).toBeVisible();
    await card.getByRole("button", { name: "Log a bath" }).click();
    await expect(page.getByText("Bath logged: Sponge bath")).toBeVisible();
    await expect(card.getByText(/^Bathed today · /)).toBeVisible();
    await expect(page.getByRole("list", { name: "Today" }).getByText("Sponge bath")).toBeVisible();
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(card.getByText("No baths logged yet")).toBeVisible();
    await card.getByRole("button", { name: "Log a bath" }).click();

    await card.getByRole("button", { name: "Bath time: details" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByText("1 this week")).toBeVisible();
    await expect(sheet.getByText(/three baths a week/)).toBeVisible();
    await page.waitForTimeout(300);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `bath details: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);

    // Hiding is undoable and can be reversed from Settings.
    await sheet.getByRole("button", { name: "Hide Bath time from Home" }).click();
    await expect(card.getByText("Bath time", { exact: true })).toHaveCount(0);
    await openHomeSettings(page);
    await page.getByRole("switch", { name: "Daily care: baths" }).click();
    await page.getByRole("link", { name: "Home" }).first().click();
    await expect(card.getByText("Bath time", { exact: true })).toBeVisible();
  });

  test("Quick log records the full details, and the Log can find, edit and delete the bath", async ({ page }) => {
    await onboard(page);
    await page.getByRole("button", { name: "Quick log" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("radio", { name: "Bath", exact: true }).click();
    await expect(sheet.getByText(/sponge baths are recommended/)).toBeVisible();
    await sheet.getByRole("button", { name: "Tub", exact: true }).click();
    await sheet.getByRole("button", { name: "10 min", exact: true }).click();
    await sheet.getByRole("switch", { name: "Hair washed" }).click();
    await sheet.getByRole("button", { name: "More details" }).click();
    for (const chip of ["Soap", "Shampoo", "Dry", "Calm"]) await sheet.getByRole("button", { name: chip, exact: true }).click();
    await expect(sheet.getByRole("button", { name: "Shampoo", exact: true })).toHaveAttribute("aria-pressed", "true");
    await sheet.getByLabel("Note").fill("Loved the splashing");
    await page.waitForTimeout(300);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `bath tab: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
    await sheet.getByRole("button", { name: "Log bath" }).click();
    await expect(page.getByText("Bath logged: Tub")).toBeVisible();

    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await expect(page.getByText("Bath · Tub · hair washed · 10 min")).toBeVisible();
    await expect(page.getByText("Soap · Shampoo · Dry · Calm · Loved the splashing")).toBeVisible();

    await page.getByRole("button", { name: /Search & filter/ }).click();
    await page.getByLabel("Search entries").fill("shampoo");
    await expect(page.getByText("Bath · Tub · hair washed · 10 min")).toBeVisible();
    await page.getByLabel("Search entries").fill("");
    await page.getByLabel("Show").selectOption("bath");
    await expect(page.getByText("Bath · Tub · hair washed · 10 min")).toBeVisible();

    await page.getByRole("button", { name: "Edit" }).first().click();
    const edit = page.getByRole("dialog");
    await expect(edit.getByRole("heading", { name: "Edit bath" })).toBeVisible();
    await expect(edit.getByRole("button", { name: "Soap", exact: true })).toHaveAttribute("aria-pressed", "true");
    await edit.getByRole("button", { name: "Shower", exact: true }).click();
    await edit.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Bath · Shower · hair washed · 10 min")).toBeVisible();

    await page.getByRole("button", { name: "Delete" }).first().click();
    await expect(page.getByText("Bath · Shower · hair washed · 10 min")).toHaveCount(0);
    await page.getByRole("button", { name: "Undo" }).click();
    await expect(page.getByText("Bath · Shower · hair washed · 10 min")).toBeVisible();
  });

  test("bath can be a Home tracker, within the limit of three", async ({ page }) => {
    await onboard(page);
    await page.getByRole("button", { name: "Customize trackers" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("switch", { name: "Bath" }).click();
    await expect(sheet.getByRole("radiogroup", { name: "Days between baths" })).toBeVisible();
    await sheet.getByRole("switch", { name: "Diaper" }).click();
    await expect(sheet.getByRole("switch", { name: "Nap" })).toBeDisabled();
    await expect(sheet.getByText("Up to three at a time. Turn one off to pick another.")).toBeVisible();
    await sheet.getByRole("button", { name: "Close" }).click();

    await expect(page.getByText("No baths yet")).toBeVisible();
    await page.getByRole("button", { name: "Log a bath" }).click();
    await expect(page.getByRole("img", { name: /^Last bath .* ago$/ })).toBeVisible();
  });

  test("a home-screen link opens Quick log on the Bath tab", async ({ page }) => {
    await onboard(page);
    await page.goto("/app?quick=bath");
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("radio", { name: "Bath", exact: true })).toHaveAttribute("aria-checked", "true");
    await expect(sheet.getByRole("button", { name: "Log bath" })).toBeVisible();
  });

  test("baths show up in trends, the pediatrician report and as a reminder preset", async ({ page }) => {
    await onboard(page);
    await page.getByRole("button", { name: "Quick log" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("radio", { name: "Bath", exact: true }).click();
    await sheet.getByRole("button", { name: "More details" }).click();
    await sheet.getByRole("button", { name: "Dry", exact: true }).click();
    await sheet.getByRole("button", { name: "Lotion or cream", exact: true }).click();
    await sheet.getByRole("button", { name: "Log bath" }).click();
    await expect(page.getByText("Bath logged: Sponge bath")).toBeVisible();

    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await page.getByRole("radio", { name: "Baths", exact: true }).click();
    await expect(page.getByRole("img", { name: "Baths per day, last 7 days" })).toBeVisible();
    await expect(page.getByText("1 in 7 days · about 1 a week")).toBeVisible();

    await page.goto("/app/report");
    const report = page.getByRole("heading", { name: "Baths & skin" });
    await expect(report).toBeVisible();
    await expect(page.getByRole("cell", { name: "Dry", exact: true })).toBeVisible();
    await expect(page.getByRole("cell", { name: "Lotion or cream", exact: true })).toBeVisible();

    await page.getByRole("link", { name: "Reminders" }).first().click();
    await page.getByRole("button", { name: "Add reminder" }).click();
    const rem = page.getByRole("dialog");
    await rem.getByRole("radio", { name: "Bath time" }).click();
    await expect(rem.getByLabel("Title")).toHaveValue("Bath time");
    await expect(rem.getByRole("radio", { name: "Weekly" })).toHaveAttribute("aria-checked", "true");
    await expect(rem.getByRole("button", { name: "Wed", exact: true })).toHaveAttribute("aria-pressed", "true");
    await expect(rem.getByRole("button", { name: "Tue", exact: true })).toHaveAttribute("aria-pressed", "false");
    await rem.getByRole("button", { name: "Save" }).click();
    await expect(page.getByText("Bath time", { exact: true }).first()).toBeVisible();
  });
});

test.describe("defaults and a leaner Home", () => {
  test.use({ colorScheme: "light" });

  test("one-tap grid has three amounts and three diaper types, sections can be reordered, and compact is suggested for three rings", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await onboard(page);
    const oneTap = page.getByRole("region", { name: "One-tap log" });
    await expect(oneTap.getByRole("button")).toHaveCount(6);
    await expect(oneTap.getByRole("button", { name: "Other" })).toHaveCount(0);
    await oneTap.getByRole("button", { name: "Log 3 oz" }).click();
    await expect(oneTap.getByRole("button", { name: "Last 3 oz, log again" })).toBeVisible();

    const today = page.getByRole("list", { name: "Today" });
    await expect(today).toBeVisible();
    expect((await today.boundingBox())!.y).toBeGreaterThan((await oneTap.boundingBox())!.y);

    await openHomeSettings(page);
    for (let i = 0; i < 3; i++) await page.getByRole("button", { name: "Move Today up" }).click();
    await expect(page.getByRole("button", { name: "Move Today up" })).toHaveAttribute("aria-disabled", "true");
    await page.getByRole("link", { name: "Home" }).first().click();
    expect((await today.boundingBox())!.y).toBeLessThan((await oneTap.boundingBox())!.y);

    await page.getByRole("button", { name: "Customize trackers" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("button", { name: "Use compact" })).toHaveCount(0);
    await sheet.getByRole("switch", { name: "Diaper" }).click();
    await sheet.getByRole("switch", { name: "Nap" }).click();
    await sheet.getByRole("button", { name: "Use compact" }).click();
    await expect(sheet.getByRole("radio", { name: "Compact" })).toHaveAttribute("aria-checked", "true");
    await expect(sheet.getByRole("button", { name: "Use compact" })).toHaveCount(0);
  });

  test("default milk and bath type are used for one-tap logs, and the Today strip can be hidden", async ({ page }) => {
    await onboard(page);
    await openPreferences(page);
    await page.getByLabel("Default milk for bottles").selectOption("formula");
    await page.getByLabel("Default bath type").selectOption("tub");

    await page.getByRole("link", { name: "Home" }).first().click();
    await page.getByRole("button", { name: "Log 3 oz" }).click();
    await page.getByRole("region", { name: "Daily care" }).getByRole("button", { name: "Log a bath" }).click();
    await expect(page.getByText("Bath logged: Tub")).toBeVisible();
    await expect(page.getByRole("list", { name: "Today" })).toBeVisible();

    await page.getByRole("button", { name: "Quick log" }).click();
    await expect(page.getByRole("dialog").getByRole("button", { name: /More options · Formula/ })).toBeVisible();
    await page.keyboard.press("Escape");

    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await expect(page.getByText("Formula", { exact: true })).toBeVisible();

    await openHomeSettings(page);
    await page.getByRole("switch", { name: "Show today's entries on Home" }).click();
    await page.getByRole("link", { name: "Home" }).first().click();
    await expect(page.getByRole("region", { name: "At a glance" })).toBeVisible();
    await expect(page.getByRole("list", { name: "Today" })).toHaveCount(0);
  });
});

test.describe("accessibility and edge cases", () => {
  test.use({ colorScheme: "light" });

  test("skip link, per-screen titles and arrow keys in radio groups", async ({ page }) => {
    await onboard(page);
    await expect(page).toHaveTitle(/^Home - Ada - MyBabyLog$/);
    await page.keyboard.press("Tab");
    const skip = page.getByRole("link", { name: "Skip to content" });
    await expect(skip).toBeFocused();
    expect(await skip.evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("solid");
    await page.keyboard.press("Enter");
    await expect(page.locator("main#main")).toBeFocused();
    // The focused <main> must not draw a ring across the screen.
    expect(await page.locator("main#main").evaluate((el) => getComputedStyle(el).outlineStyle)).toBe("none");

    await page.getByRole("link", { name: "Log", exact: true }).first().click();
    await expect(page).toHaveTitle(/^Log - Ada/);

    await openPreferences(page);
    await expect(page).toHaveTitle(/^Settings - Ada/);
    const light = page.getByRole("radio", { name: "Light", exact: true });
    await light.click();
    await light.press("ArrowRight");
    await expect(page.getByRole("radio", { name: "Dark", exact: true })).toBeFocused();
    await expect(page.getByRole("radio", { name: "Dark", exact: true })).toHaveAttribute("aria-checked", "true");
    await expect(page.locator("html")).toHaveAttribute("data-theme", "dark");
  });

  test("entries can't be logged in the future and the last active baby can't be archived", async ({ page }) => {
    await onboard(page);
    await page.getByRole("button", { name: "Quick log" }).click();
    const sheet = page.getByRole("dialog");
    await sheet.getByRole("radio", { name: "Diaper", exact: true }).click();
    await sheet.getByRole("button", { name: "Pick time" }).click();
    const tomorrow = new Date(Date.now() + 86_400_000);
    const local = `${tomorrow.getFullYear()}-${String(tomorrow.getMonth() + 1).padStart(2, "0")}-${String(tomorrow.getDate()).padStart(2, "0")}T10:00`;
    await sheet.getByLabel("When").fill(local);
    await sheet.getByRole("button", { name: "Wet", exact: true }).click();
    await expect(sheet.getByRole("alert")).toHaveText(/in the future/);
    await expect(sheet).toBeVisible();
    await page.keyboard.press("Escape");

    await page.getByRole("link", { name: "Settings" }).first().click();
    await page.getByRole("button", { name: "Add baby" }).click();
    const babySheet = page.getByRole("dialog");
    await babySheet.getByLabel("Name").fill("Bo");
    await babySheet.getByRole("button", { name: /Save|Add/ }).last().click();
    await page.getByRole("button", { name: "Archive: Bo" }).click();
    await page.getByRole("button", { name: "Archive: Ada" }).click();
    await expect(page.getByText("At least one baby must stay active.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
  });

  test("at 320 px wide nothing scrolls sideways, even with long names", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 640 });
    await onboard(page, "Maximiliano-Alejandro-Bartholomew-Fitzgerald-de-la-Trinidad");
    for (const route of ["/app", "/app/log", "/app/growth", "/app/medications", "/app/report", "/app/reminders", "/app/foods", "/app/settings"]) {
      await page.goto(route);
      await page.waitForTimeout(300);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      expect(overflow, route).toBeLessThanOrEqual(1);
    }
  });

  test("tablet layouts: nothing scrolls sideways and no button label is cut off", async ({ page }) => {
    test.setTimeout(120_000);
    await onboard(page);
    await page.evaluate(async () => {
      const db = await new Promise<IDBDatabase>((res) => {
        const r = indexedDB.open("mybaby");
        r.onsuccess = () => res(r.result);
      });
      await new Promise<void>((res) => {
        const tx = db.transaction("settings", "readwrite");
        tx.objectStore("settings").put({ key: "homeTrackers", value: ["feed", "diaper", "nap"] });
        tx.objectStore("settings").put({ key: "locale", value: "es" });
        tx.oncomplete = () => res();
      });
      db.close();
    });
    for (const size of [
      { width: 768, height: 1024 },
      { width: 1024, height: 768 },
      { width: 1180, height: 820 },
    ]) {
      await page.setViewportSize(size);
      for (const route of ["/app", "/app/log", "/app/growth", "/app/medications", "/app/visits", "/app/milestones", "/app/report", "/app/settings"]) {
        await page.goto(route);
        await page.waitForTimeout(300);
        const where = `${size.width}px ${route}`;
        expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth), where).toBeLessThanOrEqual(1);
        const clipped = await page.evaluate(() =>
          [...document.querySelectorAll("main button")]
            .filter((b) => (b as HTMLElement).offsetParent !== null)
            .flatMap((b) => [b, ...b.querySelectorAll(".truncate")])
            .filter((el) => el.textContent?.trim() && el.scrollWidth > el.clientWidth + 1)
            .map((el) => el.textContent?.trim()),
        );
        expect(clipped, where).toEqual([]);
      }
    }
  });

  test("a storage failure shows a clear message with ways to recover", async ({ page }) => {
    await page.addInitScript(() => {
      IDBFactory.prototype.open = function () {
        throw new DOMException("Storage is blocked", "UnknownError");
      };
    });
    await page.goto("/app");
    await expect(page.getByRole("heading", { name: "Couldn't open your saved data" })).toBeVisible();
    await expect(page.getByText(/Your entries stay on this device/)).toBeVisible();
    await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();
    await expect(page.getByRole("button", { name: "Reload app" })).toBeVisible();
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `error screen: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);

    // The problem can be reported from here, with the error attached.
    await page.getByRole("button", { name: "Report this problem" }).click();
    const sheet = page.getByRole("dialog");
    await expect(sheet.getByRole("heading", { name: "Send feedback" })).toBeVisible();
    await expect(sheet.getByRole("radio", { name: "Problem" })).toHaveAttribute("aria-checked", "true");
  });
});

test.describe("feedback", () => {
  // The service worker would answer /api/feedback before page.route() sees it.
  test.use({ colorScheme: "light", serviceWorkers: "block" });

  async function openFeedback(page: Page) {
    await page.getByRole("link", { name: "Settings" }).first().click();
    await page.getByRole("button", { name: "Send feedback" }).click();
    return page.getByRole("dialog");
  }

  test("sends a message with technical details but no baby data, and keeps a draft until sent", async ({ page }) => {
    let sent: Record<string, unknown> | null = null;
    await page.route("**/api/feedback", async (route) => {
      if (route.request().method() === "GET") return route.fulfill({ json: { enabled: true, email: null } });
      sent = route.request().postDataJSON();
      return route.fulfill({ json: { ok: true } });
    });
    await onboard(page, "Zuzanna");
    let sheet = await openFeedback(page);
    await sheet.getByRole("radio", { name: "Idea" }).click();
    await sheet.getByLabel("Message").fill("Please add a twins mode");
    await sheet.getByRole("button", { name: "Close" }).click();

    sheet = await openFeedback(page);
    await expect(sheet.getByLabel("Message")).toHaveValue("Please add a twins mode");
    await sheet.getByLabel("Email for a reply (optional)").fill("nope");
    await sheet.getByRole("button", { name: "Send", exact: true }).click();
    await expect(sheet.getByRole("alert")).toHaveText("That email doesn't look right.");
    await sheet.getByLabel("Email for a reply (optional)").fill("parent@example.com");
    await page.waitForTimeout(300);
    const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
    expect(results.violations.map((v) => `feedback sheet: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
    await sheet.getByRole("button", { name: "Send", exact: true }).click();
    await expect(sheet.getByText("Thanks! Your message was sent.")).toBeVisible();

    expect(sent).toMatchObject({ kind: "idea", message: "Please add a twins mode", email: "parent@example.com", website: "" });
    expect((sent as unknown as { details: Record<string, string> }).details).toMatchObject({ route: "/app/settings", installed: "no" });
    expect(JSON.stringify(sent)).not.toContain("Zuzanna");

    await sheet.getByRole("button", { name: "Close" }).last().click();
    sheet = await openFeedback(page);
    await expect(sheet.getByLabel("Message")).toHaveValue("");
  });

  test("says when feedback isn't set up on the server", async ({ page }) => {
    await onboard(page);
    const sheet = await openFeedback(page);
    await expect(sheet.getByText("Feedback isn't set up on this server yet.")).toBeVisible();
    await expect(sheet.getByRole("button", { name: "Send", exact: true })).toHaveCount(0);
  });
});

test.describe("i18n and themes", () => {
  test("switches to Spanish", async ({ page }) => {
    await onboard(page);
    await openPreferences(page);
    await page.getByRole("radio", { name: "Español" }).click();
    await expect(page.getByRole("link", { name: "Inicio" }).first()).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("lang", "es");
  });

  for (const theme of ["Light", "Dark", "Night"]) {
    test(`no WCAG A/AA violations in ${theme} theme`, async ({ page }) => {
      // Walks most of the app; needs headroom when the whole suite runs in parallel.
      test.setTimeout(90_000);
      await onboard(page);
      await page.getByRole("button", { name: "Log 3 oz" }).click();
      await openPreferences(page);
      await page.getByRole("radio", { name: theme, exact: true }).click();

      // Home with all three trackers: asleep, then awake.
      await page.getByRole("link", { name: "Home", exact: true }).first().click();
      await page.getByRole("button", { name: "Customize trackers" }).click();
      await page.getByRole("switch", { name: "Diaper" }).click();
      await page.getByRole("switch", { name: "Nap" }).click();
      await page.getByRole("button", { name: "Close" }).click();
      await page.getByRole("button", { name: "Wet", exact: true }).click();
      await page.getByRole("button", { name: "Sleep", exact: true }).click();
      await expect(page.getByRole("img", { name: /Sleeping for/ })).toBeVisible();
      await page.waitForTimeout(300);
      const trackerResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(trackerResults.violations.map((v) => `trackers asleep: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
      await page.getByRole("button", { name: "Wake up" }).click();
      await expect(page.getByRole("img", { name: /Awake for/ })).toBeVisible();

      // The compact hero layout.
      await page.getByRole("button", { name: "Customize trackers" }).click();
      await page.getByRole("radio", { name: "Compact" }).click();
      await page.getByRole("button", { name: "Close" }).click();
      await page.waitForTimeout(300);
      const compactResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(compactResults.violations.map((v) => `compact hero: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);

      // Quick log on solids and on diaper details.
      await page.getByRole("button", { name: "Quick log" }).click();
      const quick = page.getByRole("dialog");
      await quick.getByRole("radio", { name: "Solids", exact: true }).click();
      await quick.getByLabel("Food").fill("Banana");
      await page.waitForTimeout(300);
      const solidsResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(solidsResults.violations.map((v) => `quick log solids: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
      await quick.getByRole("radio", { name: "Diaper", exact: true }).click();
      await quick.getByRole("button", { name: "More details" }).click();
      await page.waitForTimeout(300);
      const diaperResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(diaperResults.violations.map((v) => `quick log diaper: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
      await page.keyboard.press("Escape");
      for (const link of ["Home", "Log", "Health", "Reminders", "Settings"]) {
        await page.getByRole("link", { name: link, exact: true }).first().click();
        await page.waitForTimeout(300);
        if (link === "Log") {
          await page.getByRole("button", { name: /Search & filter/ }).click();
          // Let the panel finish fading in; mid-fade text would fail the contrast check.
          await page.locator(".animate-expand").first().evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
        }
        const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(results.violations.map((v) => `${link}: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
      }

      // Vaccines: the schedule chooser and the checklist with a dose due.
      await page.getByRole("link", { name: "Health", exact: true }).first().click();
      await page.getByRole("link", { name: "Vaccines", exact: true }).first().click();
      for (const step of ["chooser", "checklist"]) {
        if (step === "checklist") await page.getByRole("button", { name: "Use this schedule" }).first().click();
        await page.waitForTimeout(300);
        const vaccineResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(vaccineResults.violations.map((v) => `vaccines ${step}: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
      }

      // Medications, Doctor visits, Milestones, and Pediatrician report pages
      for (const tab of ["Meds", "Visits", "Milestones", "Foods"]) {
        await page.getByRole("link", { name: tab, exact: true }).first().click();
        await page.waitForTimeout(300);
        const tabResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
        expect(tabResults.violations.map((v) => `${tab}: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
      }

      await page.getByRole("link", { name: "Visits", exact: true }).first().click();
      await page.getByRole("link", { name: "Pediatrician PDF" }).click();
      await page.waitForTimeout(300);
      const reportResults = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa", "wcag22aa"]).analyze();
      expect(reportResults.violations.map((v) => `report: ${v.id} (${v.nodes[0]?.target})`)).toEqual([]);
    });
  }
});

test.describe("sharing between two parents", () => {
  test.use({ colorScheme: "light" });

  test("an app with its own empty storage (installed PWA) can join by pasting the link", async ({ page, browser, baseURL }) => {
    await onboard(page);
    await page.getByRole("link", { name: "Settings" }).first().click();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    const trigger = page.getByRole("button", { name: /Share with your partner/ });
    if ((await trigger.isVisible()) && (await trigger.getAttribute("aria-expanded")) === "false") await trigger.click();
    await page.getByRole("button", { name: "Share Ada" }).click();
    await page.getByRole("button", { name: "Invite link" }).click();
    const link = await page.getByRole("textbox", { name: "Invite link" }).inputValue();

    const fresh = await browser.newContext({ baseURL });
    const installed = await fresh.newPage();
    await installed.goto("/app");
    await installed.getByLabel("Link from your partner").fill(link);
    await installed.getByRole("button", { name: "Join with link" }).click();
    await expect(installed.getByRole("heading", { name: "Join Ada's log" })).toBeVisible();
    await installed.getByRole("checkbox", { name: "I understand" }).check();
    await installed.getByRole("button", { name: "Join and sync" }).click();
    await expect(installed.getByRole("heading", { name: "Ada", level: 1 })).toBeVisible();
    await fresh.close();
  });

  test("partner joins with the invite link, entries sync both ways, and sharing can be stopped", async ({ page, browser, baseURL }) => {
    await onboard(page);
    await page.getByRole("link", { name: "Settings" }).first().click();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    const trigger = page.getByRole("button", { name: /Share with your partner/ });
    if ((await trigger.isVisible()) && (await trigger.getAttribute("aria-expanded")) === "false") await trigger.click();
    await page.getByRole("button", { name: "Share Ada" }).click();
    await page.getByRole("button", { name: "Invite link" }).click();
    const link = await page.getByRole("textbox", { name: "Invite link" }).inputValue();
    expect(link).toContain("/join#s=");

    // The second parent opens the link on their own device (separate storage).
    const partnerContext = await browser.newContext({ baseURL });
    const partner = await partnerContext.newPage();
    await partner.goto(link);
    await expect(partner.getByRole("heading", { name: "Join Ada's log" })).toBeVisible();
    await partner.getByRole("checkbox", { name: "I understand" }).check();
    await partner.getByRole("button", { name: "Join and sync" }).click();
    await expect(partner.getByRole("heading", { name: "Ada", level: 1 })).toBeVisible();

    const sees = async (who: Page, text: string) => {
      await who.getByRole("link", { name: "Log" }).first().click();
      await expect(async () => {
        await who.evaluate(() => window.dispatchEvent(new Event("focus")));
        await expect(who.getByText(text).first()).toBeVisible({ timeout: 1_000 });
      }).toPass({ timeout: 20_000 });
      await who.getByRole("link", { name: "Home" }).first().click();
    };

    await page.getByRole("link", { name: "Home" }).first().click();
    await page.getByRole("button", { name: "Log 3 oz" }).click();
    await sees(partner, "3 oz");
    await partner.getByRole("button", { name: "Log 2 oz" }).click();
    await sees(page, "2 oz");

    await page.getByRole("link", { name: "Settings" }).first().click();
    await expect(page.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    if ((await trigger.isVisible()) && (await trigger.getAttribute("aria-expanded")) === "false") await trigger.click();
    page.once("dialog", (d) => void d.accept());
    await page.getByRole("button", { name: "Stop sharing" }).click();
    await expect(page.getByRole("button", { name: "Share Ada" })).toBeVisible();

    await partner.getByRole("link", { name: "Settings" }).first().click();
    await expect(partner.getByRole("heading", { name: "Settings", level: 1 })).toBeVisible();
    const partnerTrigger = partner.getByRole("button", { name: /Share with your partner/ });
    if ((await partnerTrigger.isVisible()) && (await partnerTrigger.getAttribute("aria-expanded")) === "false") await partnerTrigger.click();
    await expect(async () => {
      await partner.evaluate(() => window.dispatchEvent(new Event("focus")));
      await expect(partner.getByText("Sharing was stopped.")).toBeVisible({ timeout: 1_000 });
    }).toPass({ timeout: 20_000 });
    await partnerContext.close();
  });
});

test.describe("privacy and offline", () => {
  test("makes no requests to third-party origins", async ({ page, baseURL }) => {
    const foreign: string[] = [];
    page.on("request", (r) => {
      if (!r.url().startsWith(baseURL!) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) foreign.push(r.url());
    });
    await onboard(page);
    await page.getByRole("button", { name: "Log 3 oz" }).click();
    for (const link of ["Health", "Reminders", "Settings"]) await page.getByRole("link", { name: link }).first().click();
    expect(foreign).toEqual([]);
  });

  test("works offline after the first visit", async ({ page, context }) => {
    await onboard(page);
    await page.evaluate(async () => {
      await navigator.serviceWorker.ready;
    });
    await page.reload(); // now controlled by the service worker
    await expect(page.getByRole("heading", { name: "Ada", level: 1 })).toBeVisible();

    await context.setOffline(true);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Ada", level: 1 })).toBeVisible();
    await page.getByRole("button", { name: "Log 2 oz" }).click();
    await expect(page.getByText("Logged 2 oz")).toBeVisible();

    await page.getByRole("link", { name: "Health" }).first().click();
    await expect(page.getByRole("heading", { name: "Growth", level: 1 })).toBeVisible();
    await expect(page.getByRole("img", { name: /Growth chart/ })).toBeVisible();
  });
});
