"use client";

import clsx from "clsx";
import { Bell, ClipboardList, HeartPulse, House, Plus, Settings, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useEntryCount, useActiveBaby, useBabies } from "@/db/hooks";
import { db } from "@/db/schema";
import { detectLocale, ensureDeviceId, setSetting, useSettings } from "@/db/settings";
import type { Baby, ID, ThemeSetting } from "@/db/types";
import { Onboarding } from "@/features/onboarding";
import { QuickLogSheet } from "@/features/feeding/quick-log";
import { DueBanner, ReminderEngine } from "@/features/reminders/engine";
import { PushSync } from "@/features/push/push-sync";
import { SyncRunner } from "@/features/sync/sync-runner";
import { VaccineReminderSync } from "@/features/vaccines/sync";
import { I18nProvider, useT, type MessageKey } from "@/i18n";
import { BRAND } from "@/lib/brand";
import { requestPersistence } from "@/lib/pwa";
import { applyTheme } from "@/lib/theme";
import { useDocumentTitle } from "@/lib/use-document-title";
import { AppContextProvider, type QuickLogOptions, type QuickTab } from "./app-context";
import { BabyAvatar } from "./baby-avatar";
import { LoadError, type LoadProblem } from "./load-error";
import { ThemeToggle } from "./theme-toggle";
import { ToastProvider, radioKeyDown } from "./ui";

const NAV: { href: string; label: MessageKey; icon: LucideIcon; also?: string[] }[] = [
  { href: "/app", label: "nav.home", icon: House },
  { href: "/app/log", label: "nav.log", icon: ClipboardList },
  { href: "/app/growth", label: "nav.health", icon: HeartPulse, also: ["/app/vaccines", "/app/medications", "/app/visits", "/app/milestones", "/app/foods", "/app/report"] },
  { href: "/app/reminders", label: "nav.reminders", icon: Bell },
  { href: "/app/settings", label: "nav.settings", icon: Settings },
];

const isNightHours = (d = new Date()) => d.getHours() >= 21 || d.getHours() < 6;
const SLOW_LOAD_MS = 8_000;

const ROUTE_TITLES: [string, MessageKey][] = [
  ["/app/log", "nav.log"],
  ["/app/growth", "nav.growth"],
  ["/app/vaccines", "nav.vaccines"],
  ["/app/medications", "nav.meds"],
  ["/app/visits", "nav.visits"],
  ["/app/milestones", "nav.milestones"],
  ["/app/foods", "nav.foods"],
  ["/app/report", "report.title"],
  ["/app/reminders", "nav.reminders"],
  ["/app/settings", "nav.settings"],
];

function useThemeSync(theme: ThemeSetting | undefined, nightAuto: boolean) {
  const [night, setNight] = useState(() => isNightHours());

  useEffect(() => {
    if (!nightAuto) return;
    const id = setInterval(() => setNight(isNightHours()), 60_000);
    return () => clearInterval(id);
  }, [nightAuto]);

  useEffect(() => {
    if (!theme) return;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const apply = () => {
      if (theme === "system") applyTheme(nightAuto && night ? "night" : media.matches ? "dark" : "light");
      else applyTheme(theme);
    };
    apply();
    localStorage.setItem("theme", theme);
    if (theme !== "system") return;
    media.addEventListener("change", apply);
    return () => media.removeEventListener("change", apply);
  }, [theme, nightAuto, night]);
}

function BrandMark() {
  return (
    <span className="flex items-center gap-2 text-xl font-extrabold tracking-tight">
      <span
        aria-hidden
        className="grid size-9 place-items-center rounded-xl text-lg"
        style={{ background: "linear-gradient(135deg, #e8803f, #c2492b)", color: "#fff3e6" }}
      >
        ☾
      </span>
      {BRAND.name}
    </span>
  );
}

function BabySwitcher({ babies, activeId, onSelect, label }: { babies: Baby[]; activeId: ID; onSelect: (id: ID) => void; label: string }) {
  if (babies.length < 2) return null;
  return (
    <div
      role="radiogroup"
      aria-label={label}
      onKeyDown={(e) => radioKeyDown(e, babies.map((b) => b.id), activeId, onSelect)}
      className="flex gap-2 lg:flex-wrap"
    >
      {babies.map((b) => {
        const active = b.id === activeId;
        return (
          <button
            key={b.id}
            type="button"
            role="radio"
            aria-checked={active}
            tabIndex={active ? 0 : -1}
            onClick={() => onSelect(b.id)}
            className={clsx(
              "flex min-h-12 max-w-full shrink-0 items-center gap-2 rounded-full border-2 py-1 pl-1.5 pr-4 font-bold transition",
              active ? "border-primary bg-surface shadow-soft" : "border-transparent bg-surface2",
            )}
          >
            <BabyAvatar baby={b} size="sm" />
            <span className="max-w-[11rem] truncate">{b.name}</span>
          </button>
        );
      })}
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const settings = useSettings();
  const babies = useBabies();
  const baby = useActiveBaby(babies, settings?.activeBabyId);
  const count = useEntryCount();

  useThemeSync(settings?.theme, settings?.nightAuto ?? false);

  useEffect(() => {
    if (settings) void ensureDeviceId();
  }, [settings]);

  useEffect(() => {
    if (settings) document.documentElement.lang = settings.locale;
  }, [settings]);

  // Ask for durable storage once there is something worth protecting.
  useEffect(() => {
    if (count && count > 0) void requestPersistence();
  }, [count]);

  // Live queries don't surface a database that fails to open, and opening can also stall (for example while
  // another tab upgrades it). Either way, say so instead of leaving a blank page.
  const loaded = Boolean(settings && babies);
  const [problem, setProblem] = useState<LoadProblem | null>(null);
  const openDb = useCallback(() => {
    db.open().catch(() => setProblem("storage"));
  }, []);
  useEffect(openDb, [openDb]);
  useEffect(() => {
    if (loaded) return;
    const id = setTimeout(() => setProblem((p) => p ?? "slow"), SLOW_LOAD_MS);
    return () => clearTimeout(id);
  }, [loaded]);

  if (!settings || !babies) {
    return problem ? (
      <I18nProvider locale={detectLocale()}>
        <main className="min-h-dvh">
          <LoadError
            problem={problem}
            retry={
              problem === "storage"
                ? () => {
                    setProblem(null);
                    openDb();
                  }
                : undefined
            }
          />
        </main>
      </I18nProvider>
    ) : (
      <div className="min-h-dvh" aria-busy="true" />
    );
  }

  return (
    <I18nProvider locale={settings.locale}>
      <ToastProvider>
        {!baby || settings.disclaimerAcceptedAt === null ? (
          <Onboarding settings={settings} />
        ) : (
          <Frame settings={settings} babies={babies} baby={baby}>
            {children}
          </Frame>
        )}
      </ToastProvider>
    </I18nProvider>
  );
}

type FrameProps = {
  settings: NonNullable<ReturnType<typeof useSettings>>;
  babies: NonNullable<ReturnType<typeof useBabies>>;
  baby: NonNullable<ReturnType<typeof useActiveBaby>>;
  children: ReactNode;
};

function Frame({ settings, babies, baby, children }: FrameProps) {
  const t = useT();
  const pathname = usePathname();
  const [quick, setQuick] = useState<QuickLogOptions & { open: boolean; tab: QuickTab }>(() => {
    // Home-screen / Siri Shortcut deep links: /app?quick=feed, diaper, sleep, bath or solid
    const q = new URLSearchParams(window.location.search).get("quick");
    const tab: QuickTab = q === "diaper" || q === "sleep" || q === "bath" ? q : "feed";
    return { open: q === "feed" || q === "diaper" || q === "sleep" || q === "bath" || q === "solid", tab, solid: q === "solid" };
  });

  const openQuickLog = useCallback((opts?: QuickLogOptions) => {
    setQuick({
      open: true,
      tab: opts?.editSleepId ? "sleep" : opts?.editDiaperId ? "diaper" : opts?.editBathId ? "bath" : (opts?.tab ?? "feed"),
      editFeedingId: opts?.editFeedingId,
      editSleepId: opts?.editSleepId,
      editDiaperId: opts?.editDiaperId,
      editBathId: opts?.editBathId,
      solid: opts?.solid,
    });
  }, []);

  useEffect(() => {
    if (window.location.search.includes("quick=")) window.history.replaceState(null, "", window.location.pathname);
  }, []);

  // Every screen gets its own tab title so it can be told apart in tabs, history and screen readers.
  const titleKey = ROUTE_TITLES.find(([prefix]) => pathname.startsWith(prefix))?.[1] ?? "nav.home";
  useDocumentTitle(`${t(titleKey)} - ${baby.name} - ${BRAND.name}`);

  const value = useMemo(
    () => ({ settings, babies, baby, setActiveBaby: (id: ID) => void setSetting("activeBabyId", id), openQuickLog }),
    [settings, babies, baby, openQuickLog],
  );

  const isActive = (href: string, also: string[] = []) =>
    href === "/app" ? pathname === "/app" : [href, ...also].some((p) => pathname.startsWith(p));

  const switcher = (
    <BabySwitcher
      babies={babies}
      activeId={baby.id}
      onSelect={value.setActiveBaby}
      label={t("nav.switchBaby")}
    />
  );

  return (
    <AppContextProvider value={value}>
      <ReminderEngine />
      <PushSync />
      <VaccineReminderSync />
      <SyncRunner />
      <a
        href="#main"
        className="sr-only z-50 rounded-2xl bg-primary px-5 py-3 font-bold text-primary-fg focus:not-sr-only focus:fixed focus:left-4 focus:top-4"
      >
        {t("nav.skip")}
      </a>
      <div className="min-h-dvh lg:grid lg:grid-cols-[16rem_minmax(0,1fr)]">
        <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-r border-line bg-surface p-5 lg:flex print:hidden">
          <div className="flex items-center justify-between gap-2">
            <BrandMark />
            <ThemeToggle toDarkLabel={t("theme.toDark")} toLightLabel={t("theme.toLight")} />
          </div>
          {switcher}
          <nav aria-label={t("nav.main")} className="flex flex-col gap-1">
            {NAV.map(({ href, label, icon: Icon, also }) => (
              <Link
                key={href}
                href={href}
                aria-current={isActive(href, also) ? "page" : undefined}
                className={clsx(
                  "flex min-h-12 items-center gap-3 rounded-2xl px-4 font-semibold",
                  isActive(href, also) ? "bg-feed-tint font-extrabold text-feed-ink" : "hover:bg-surface2",
                )}
              >
                <Icon aria-hidden className="size-5" />
                {t(label)}
              </Link>
            ))}
          </nav>
          <button
            type="button"
            onClick={() => openQuickLog()}
            className="mt-auto inline-flex min-h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-5 text-base font-bold text-primary-fg shadow-soft transition active:scale-[0.98]"
          >
            <Plus aria-hidden className="size-5" />
            {t("quick.title")}
          </button>
        </aside>

        <div className="flex min-w-0 flex-col">
          <header className="flex items-center justify-between gap-3 px-4 pb-1 pt-[calc(env(safe-area-inset-top)+0.75rem)] lg:hidden print:hidden">
            <div className="min-w-0 flex-1 overflow-x-auto">{babies.length > 1 ? switcher : <BrandMark />}</div>
            <ThemeToggle toDarkLabel={t("theme.toDark")} toLightLabel={t("theme.toLight")} />
          </header>
          <main id="main" tabIndex={-1} className="mx-auto w-full max-w-6xl min-w-0 flex-1 px-4 pb-44 pt-4 outline-none lg:p-8 lg:pb-28 print:p-0">
            <div className="min-w-0">
              <DueBanner />
              {children}
            </div>
          </main>
        </div>
      </div>

      <nav
        aria-label={t("nav.main")}
        className="fixed inset-x-0 bottom-0 z-30 rounded-t-[1.75rem] border-t border-line bg-surface px-2 pb-[max(0.35rem,env(safe-area-inset-bottom))] pt-1.5 shadow-soft lg:hidden print:hidden"
      >
        <ul className="mx-auto grid max-w-xl grid-cols-5 gap-1">
          {NAV.map(({ href, label, icon: Icon, also }) => {
            const active = isActive(href, also);
            return (
              <li key={href} className="min-w-0">
                <Link
                  href={href}
                  aria-current={active ? "page" : undefined}
                  className={clsx(
                    "flex min-h-14 flex-col items-center justify-center gap-0.5 rounded-2xl px-1 py-1.5 text-[11px] transition active:scale-[0.96]",
                    active ? "bg-feed-tint font-extrabold text-feed-ink" : "font-semibold text-muted hover:text-fg",
                  )}
                >
                  <Icon aria-hidden className="size-5 shrink-0" strokeWidth={active ? 2.4 : 2} />
                  <span className="max-w-full truncate">{t(label)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>

      {/* Thumb-zone quick action on mobile (desktop uses the sidebar button so nothing floats over cards). */}
      {!pathname.startsWith("/app/settings") && !pathname.startsWith("/app/report") && (
        <button
          type="button"
          aria-label={t("quick.title")}
          onClick={() => openQuickLog()}
          className="fixed bottom-[calc(4.9rem+env(safe-area-inset-bottom))] right-4 z-40 grid size-14 place-items-center rounded-full bg-primary text-primary-fg shadow-xl ring-4 ring-bg transition active:scale-95 lg:hidden print:hidden"
        >
          <Plus aria-hidden className="size-7" />
        </button>
      )}

      <QuickLogSheet
        open={quick.open}
        initialTab={quick.tab}
        editFeedingId={quick.editFeedingId}
        editSleepId={quick.editSleepId}
        editDiaperId={quick.editDiaperId}
        editBathId={quick.editBathId}
        solid={quick.solid}
        onClose={() =>
          setQuick((q) => ({ ...q, open: false, editFeedingId: undefined, editSleepId: undefined, editDiaperId: undefined, editBathId: undefined, solid: undefined }))
        }
      />
    </AppContextProvider>
  );
}
