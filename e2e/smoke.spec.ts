import { expect, test, type Page } from "@playwright/test";

// Broad regression guard: realistic data, every page, both locales and two themes.
// Fails on console/page errors, failed requests, horizontal overflow or placeholder text leaking into the UI.

const ROUTES = ["/", "/privacy", "/join", "/app", "/app/log", "/app/growth", "/app/vaccines", "/app/medications", "/app/visits", "/app/milestones", "/app/foods", "/app/report", "/app/reminders", "/app/settings"];

async function seed(page: Page) {
  await page.goto("/app");
  await page.getByLabel("Name").fill("Adrian");
  await page.getByRole("checkbox", { name: "I understand" }).check();
  await page.getByRole("button", { name: "Get started" }).click();
  await expect(page.getByRole("heading", { name: "Adrian", level: 1 })).toBeVisible();
  await page.evaluate(async () => {
    const db = await new Promise<IDBDatabase>((res, rej) => {
      const r = indexedDB.open("mybaby");
      r.onsuccess = () => res(r.result);
      r.onerror = () => rej(r.error);
    });
    const put = (store: string, rows: unknown[]) =>
      new Promise<void>((res, rej) => {
        const tx = db.transaction(store, "readwrite");
        rows.forEach((r) => tx.objectStore(store).put(r));
        tx.oncomplete = () => res();
        tx.onerror = () => rej(tx.error);
      });
    const babies = await new Promise<{ id: string }[]>((res) => {
      const r = db.transaction("babies").objectStore("babies").getAll();
      r.onsuccess = () => res(r.result as { id: string }[]);
    });
    const babyId = babies[0].id;
    const now = Date.now();
    const H = 3_600_000;
    const day = (ago: number) => new Date(now - ago * 86_400_000).toISOString().slice(0, 10);
    const base = (id: string, at: number) => ({ id, babyId, createdAt: at, updatedAt: at, deviceId: "seed" });
    await put("feedings", Array.from({ length: 36 }, (_, i) => ({ ...base(`F${i}`, now - i * 3 * H), kind: i % 7 === 3 ? "breast" : "bottle", at: now - i * 3 * H - 40 * 60_000, tz: "UTC", amountMl: i % 7 === 3 ? undefined : 90 + (i % 4) * 15, enteredUnit: "ml", durationSec: i % 7 === 3 ? 600 : undefined, side: i % 7 === 3 ? "left" : undefined })));
    await put("diapers", Array.from({ length: 30 }, (_, i) => ({ ...base(`D${i}`, now - i * 3 * H), at: now - i * 3 * H - 70 * 60_000, tz: "UTC", type: ["wet", "dirty", "both"][i % 3] })));
    await put("sleeps", Array.from({ length: 14 }, (_, i) => ({ ...base(`S${i}`, now - i * 5 * H), startedAt: now - i * 5 * H - 2 * H - 20 * 60_000, endedAt: now - i * 5 * H - 20 * 60_000, tz: "UTC" })));
    await put("measurements", [
      { ...base("M1", now - 60 * 86_400_000), measuredOn: day(60), weightG: 4200, lengthMm: 540, headMm: 370, source: "doctor" },
      { ...base("M2", now - 2 * 86_400_000), measuredOn: day(2), weightG: 6700, lengthMm: 640, headMm: 410, source: "home" },
    ]);
    await put("medications", [{ ...base("MED1", now - 5 * H), name: "Vitamin D", dose: 1, unit: "drop", at: now - 5 * H, tz: "UTC" }]);
    await put("visits", [{ ...base("V1", now - 10 * 86_400_000), visitedOn: day(10), reason: "2-month checkup", questions: [{ id: "q1", text: "When to start solids?", done: false }] }]);
    await put("milestones", [{ ...base("MS1", now), code: "social-smile", achievedOn: day(5) }]);
    await put("settings", [{ key: "homeTrackers", value: ["feed", "diaper", "nap"] }]);
    db.close();
  });
}

async function setLookAndFeel(page: Page, theme: string, locale: string) {
  await page.evaluate(
    async ([th, loc]) => {
      const db = await new Promise<IDBDatabase>((res) => {
        const r = indexedDB.open("mybaby");
        r.onsuccess = () => res(r.result);
      });
      await new Promise<void>((res) => {
        const tx = db.transaction("settings", "readwrite");
        tx.objectStore("settings").put({ key: "theme", value: th });
        tx.objectStore("settings").put({ key: "locale", value: loc });
        tx.oncomplete = () => res();
      });
      db.close();
      localStorage.setItem("theme", th);
    },
    [theme, locale],
  );
}

test("every page renders cleanly with realistic data (en/es, light/dark)", async ({ page }) => {
  test.setTimeout(120_000);
  const problems: string[] = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  // Vercel's analytics scripts only exist when deployed on Vercel.
  const ignorable = (text: string) => text.includes("_vercel") || text === "Failed to load resource: the server responded with a status of 404 (Not Found)";
  page.on("console", (m) => {
    if (m.type() === "error" && !ignorable(m.text())) problems.push(`console: ${m.text()}`);
  });
  page.on("response", (r) => {
    if (r.status() >= 400 && !r.url().includes("_vercel")) problems.push(`http ${r.status()}: ${r.url()}`);
  });
  // DevTools Issues panel (CSP violations, form fields without id/name, ...) feeds Lighthouse's best-practices score.
  const cdp = await page.context().newCDPSession(page);
  cdp.on("Audits.issueAdded", (e) => problems.push(`devtools issue: ${e.issue.code} ${JSON.stringify(e.issue.details).slice(0, 200)}`));
  await cdp.send("Audits.enable");
  await page.addInitScript(() => {
    const w = window as unknown as { __cls: number };
    w.__cls = 0;
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries() as unknown as { hadRecentInput: boolean; value: number }[]) if (!entry.hadRecentInput) w.__cls += entry.value;
    }).observe({ type: "layout-shift", buffered: true });
  });

  await seed(page);
  for (const [theme, locale] of [["light", "en"], ["dark", "es"]]) {
    await setLookAndFeel(page, theme, locale);
    for (const route of ROUTES) {
      await page.goto(route);
      await page.waitForTimeout(300);
      if (route === "/app") {
        await page.waitForTimeout(1000);
        const cls = await page.evaluate(() => (window as unknown as { __cls: number }).__cls);
        if (cls > 0.1) problems.push(`${theme}/${locale} Home layout shift ${cls.toFixed(3)} (limit 0.1)`);
      }
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      if (overflow > 1) problems.push(`${theme}/${locale} ${route}: horizontal overflow ${overflow}px`);
      const body = await page.locator("body").innerText();
      const leak = body.match(/.{0,25}(undefined|\[object Object\]|NaN).{0,25}/);
      if (leak) problems.push(`${theme}/${locale} ${route}: suspicious text "${leak[0]}"`);
    }
  }
  expect(problems).toEqual([]);
});
