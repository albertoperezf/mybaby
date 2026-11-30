"use client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useT } from "@/i18n";

/** Growth, Vaccines, Medications, Doctor visits, Milestones and Foods share the "Health" tab in the main navigation. */
export function HealthTabs() {
  const t = useT();
  const pathname = usePathname();
  const tabs = [
    { href: "/app/growth", label: t("nav.growth") },
    { href: "/app/vaccines", label: t("nav.vaccines") },
    { href: "/app/medications", label: t("nav.meds") },
    { href: "/app/visits", label: t("nav.visits") },
    { href: "/app/milestones", label: t("nav.milestones") },
    { href: "/app/foods", label: t("nav.foods") },
  ];
  return (
    <nav
      aria-label={t("nav.health")}
      className="mb-4 flex gap-1 overflow-x-auto rounded-2xl bg-surface2 p-1 print:hidden"
    >
      {tabs.map((tab) => {
        const active = pathname.startsWith(tab.href);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={clsx(
              "flex min-h-11 flex-1 shrink-0 items-center justify-center whitespace-nowrap rounded-xl px-3 text-xs font-bold transition sm:text-sm",
              active ? "bg-primary text-primary-fg" : "text-fg",
            )}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
