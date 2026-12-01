"use client";

import { useLiveQuery } from "dexie-react-hooks";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { MoonIllustration } from "@/components/illustrations";
import { Button, Card } from "@/components/ui";
import { db } from "@/db/schema";
import { setSetting, useSettings } from "@/db/settings";
import { SyncHttpError } from "@/features/sync/api";
import { isValidSecret } from "@/features/sync/crypto";
import { sync } from "@/features/sync/runtime";
import type { JoinPreview } from "@/features/sync/engine";
import { I18nProvider, useT } from "@/i18n";
import { useDocumentTitle } from "@/lib/use-document-title";

const readSecret = () => {
  const s = new URLSearchParams(window.location.hash.slice(1)).get("s") ?? "";
  return isValidSecret(s) ? s : null;
};

function Join({ secret, needsDisclaimer }: { secret: string | null; needsDisclaimer: boolean }) {
  const t = useT();
  const router = useRouter();
  const [preview, setPreview] = useState<JoinPreview | null>(null);
  const [error, setError] = useState<"invalid" | "offline" | null>(secret ? null : "invalid");
  const [accepted, setAccepted] = useState(!needsDisclaimer);
  const [joining, setJoining] = useState(false);
  const already = useLiveQuery(() => (preview ? db.shares.get(preview.babyId) : undefined), [preview?.babyId]);
  const heading = preview ? t("join.title", { name: preview.name }) : t("join.checking");
  useDocumentTitle(heading);

  useEffect(() => {
    if (!secret) return;
    let alive = true;
    sync
      .previewInvite(secret)
      .then((p) => alive && setPreview(p))
      .catch((e) => alive && setError(e instanceof SyncHttpError && e.status === 0 ? "offline" : "invalid"));
    return () => {
      alive = false;
    };
  }, [secret]);

  async function join() {
    if (!secret || !preview) return;
    setJoining(true);
    setError(null);
    try {
      if (needsDisclaimer) await setSetting("disclaimerAcceptedAt", Date.now());
      await sync.joinShare(secret, preview.babyId);
      router.replace("/app");
    } catch (e) {
      setError(e instanceof SyncHttpError && e.status === 0 ? "offline" : "invalid");
      setJoining(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-lg flex-col gap-5 px-4 pb-8 pt-[calc(env(safe-area-inset-top)+1.5rem)]">
      <header className="flex items-center gap-4">
        <MoonIllustration />
        <h1 className="min-w-0 break-words text-3xl font-extrabold tracking-tight">{heading}</h1>
      </header>

      {error && (
        <Card>
          <p role="alert" className="font-medium text-danger">
            {error === "offline" ? t("join.offline") : t("join.invalid")}
          </p>
        </Card>
      )}

      {preview && already && (
        <Card className="flex flex-col gap-3">
          <p>{t("join.already", { name: preview.name })}</p>
          <Link href="/app" className="inline-flex min-h-12 items-center justify-center rounded-2xl bg-primary px-5 font-bold text-primary-fg">
            {t("join.open")}
          </Link>
        </Card>
      )}

      {preview && !already && (
        <Card className="flex flex-col gap-4">
          <p>{t("join.body", { name: preview.name })}</p>
          {needsDisclaimer && (
            <>
              <p className="text-sm text-muted">{t("onboarding.disclaimer")}</p>
              <label className="flex min-h-12 items-center gap-3">
                <input type="checkbox" className="size-6 accent-[var(--primary)]" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                <span className="text-sm font-medium">{t("onboarding.accept")}</span>
              </label>
            </>
          )}
          <Button variant="primary" disabled={!accepted || joining} onClick={join}>
            {joining ? t("join.joining") : t("join.cta")}
          </Button>
        </Card>
      )}
    </main>
  );
}

export default function JoinPage() {
  const settings = useSettings();
  const locale = settings?.locale;
  useEffect(() => {
    if (locale) document.documentElement.lang = locale;
  }, [locale]);
  if (!settings) return <div className="min-h-dvh" aria-busy="true" />;
  return (
    <I18nProvider locale={settings.locale}>
      <Join secret={readSecret()} needsDisclaimer={settings.disclaimerAcceptedAt === null} />
    </I18nProvider>
  );
}
