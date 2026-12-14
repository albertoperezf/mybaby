"use client";

import { Copy } from "lucide-react";
import { Button, useToast } from "@/components/ui";
import { useT, type MessageKey } from "@/i18n";

const LINKS = [
  { quick: "feed", label: "shortcuts.feed" },
  { quick: "diaper", label: "shortcuts.diaper" },
  { quick: "sleep", label: "shortcuts.sleep" },
  { quick: "bath", label: "shortcuts.bath" },
  { quick: "solid", label: "shortcuts.solid" },
] as const satisfies readonly { quick: string; label: MessageKey }[];

/** The deep links behind Siri Shortcuts and the home-screen icon menu, with copy buttons and setup steps. */
export function ShortcutsSection() {
  const t = useT();
  const toast = useToast();
  const origin = typeof window === "undefined" ? "" : window.location.origin;

  return (
    <>
      <p className="text-sm text-muted">{t("shortcuts.intro")}</p>
      <ul className="flex flex-col gap-2">
        {LINKS.map(({ quick, label }) => {
          const url = `${origin}/app?quick=${quick}`;
          return (
            <li key={quick} className="flex items-center gap-2 rounded-2xl bg-surface2 p-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{t(label)}</p>
                <p className="break-all text-xs text-muted">{url}</p>
              </div>
              <Button
                aria-label={`${t("shortcuts.copy")}: ${t(label)}`}
                className="shrink-0 !px-3"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(url);
                    toast.show({ message: t("shortcuts.copied") });
                  } catch {
                    toast.show({ message: t("common.copyFailed") });
                  }
                }}
              >
                <Copy aria-hidden className="size-5" />
              </Button>
            </li>
          );
        })}
      </ul>
      <div className="flex flex-col gap-1.5">
        <h3 className="text-sm font-semibold">{t("shortcuts.iosTitle")}</h3>
        <ol className="list-decimal space-y-1 pl-5 text-sm text-muted">
          <li>{t("shortcuts.ios1")}</li>
          <li>{t("shortcuts.ios2")}</li>
          <li>{t("shortcuts.ios3")}</li>
        </ol>
      </div>
      <div className="flex flex-col gap-1.5">
        <h3 className="text-sm font-semibold">{t("shortcuts.androidTitle")}</h3>
        <p className="text-sm text-muted">{t("shortcuts.android1")}</p>
      </div>
    </>
  );
}
