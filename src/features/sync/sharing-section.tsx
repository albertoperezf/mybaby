"use client";

import { useLiveQuery } from "dexie-react-hooks";
import { useEffect, useState } from "react";
import { Button, Expand, useToast } from "@/components/ui";
import { useBabies } from "@/db/hooks";
import { db } from "@/db/schema";
import type { Baby, ID, Share } from "@/db/types";
import { useLocale, useT } from "@/i18n";
import { formatDayTime } from "@/lib/time";
import { httpTransport } from "./api";
import { JoinByLink } from "./join-by-link";
import { inviteUrl, sync } from "./runtime";

export const useShares = () => useLiveQuery(() => db.shares.toArray(), []);

function ShareRow({ baby, share, enabled }: { baby: Baby; share?: Share; enabled: boolean | null }) {
  const t = useT();
  const locale = useLocale();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showLink, setShowLink] = useState(false);

  async function run(action: () => Promise<void>, failure: "sharing.startError" | "sharing.stopError") {
    setBusy(true);
    setError(null);
    try {
      await action();
    } catch {
      setError(t(failure));
    } finally {
      setBusy(false);
    }
  }

  const link = share ? inviteUrl(window.location.origin, share.secret) : "";
  const canSend = typeof navigator !== "undefined" && typeof navigator.share === "function";

  return (
    <li className="flex flex-col gap-2 rounded-2xl bg-surface2 p-3">
      <p className="font-medium">{baby.name}</p>

      {!share && (
        <Button disabled={busy || enabled !== true} onClick={() => run(async () => void (await sync.startSharing(baby.id)), "sharing.startError")}>
          {busy ? t("sharing.starting") : t("sharing.start", { name: baby.name })}
        </Button>
      )}

      {share && (
        <>
          <p role="status" className="text-sm text-muted">
            {t(`sharing.status.${share.state}` as "sharing.status.ok")}
            {share.state === "ok" && share.lastSyncAt ? ` · ${t("sharing.lastSync", { at: formatDayTime(share.lastSyncAt, locale) })}` : ""}
          </p>
          {share.state === "ended" ? (
            <Button onClick={() => sync.removeShareLocally(baby.id)}>{t("sharing.remove")}</Button>
          ) : (
            <>
              <div className="flex flex-wrap gap-2">
                <Button aria-expanded={showLink} onClick={() => setShowLink((v) => !v)}>
                  {t("sharing.invite")}
                </Button>
                <Button
                  variant="ghost"
                  disabled={busy}
                  onClick={() => window.confirm(t("sharing.stopConfirm", { name: baby.name })) && run(() => sync.stopSharing(baby.id), "sharing.stopError")}
                >
                  {t("sharing.stop")}
                </Button>
              </div>
              {showLink && (
                <Expand className="flex flex-col gap-2">
                  <input
                    readOnly
                    name="invite-url"
                    aria-label={t("sharing.invite")}
                    value={link}
                    onFocus={(e) => e.currentTarget.select()}
                    className="min-h-12 w-full rounded-2xl border border-control bg-surface px-3 text-sm"
                  />
                  <p className="text-sm text-muted">{t("sharing.inviteHint", { name: baby.name })}</p>
                  <div className="flex flex-wrap gap-2">
                    <Button
                      onClick={async () => {
                        try {
                          await navigator.clipboard.writeText(link);
                          toast.show({ message: t("sharing.copied") });
                        } catch {
                          toast.show({ message: t("common.copyFailed") });
                        }
                      }}
                    >
                      {t("sharing.copy")}
                    </Button>
                    {canSend && (
                      <Button onClick={() => navigator.share({ title: baby.name, url: link }).catch(() => undefined)}>{t("sharing.send")}</Button>
                    )}
                  </div>
                </Expand>
              )}
            </>
          )}
        </>
      )}
      {error && (
        <p role="alert" className="text-sm font-medium text-danger">
          {error}
        </p>
      )}
    </li>
  );
}

/** Body of the Sharing card in Settings. */
export function SharingSection() {
  const t = useT();
  const babies = useBabies();
  const shares = useShares();
  const [enabled, setEnabled] = useState<boolean | null>(null);

  useEffect(() => {
    let alive = true;
    void httpTransport.enabled().then((v) => alive && setEnabled(v));
    return () => {
      alive = false;
    };
  }, []);

  const byBaby = new Map<ID, Share>((shares ?? []).map((s) => [s.babyId, s]));
  return (
    <>
      <p className="text-sm text-muted">{t("sharing.intro")}</p>
      <p className="text-sm text-muted">{t("sharing.backupNote")}</p>
      {enabled === false && byBaby.size === 0 && <p className="text-sm font-medium">{t("sharing.unavailable")}</p>}
      <ul className="flex flex-col gap-2">
        {babies?.map((b) => (
          <ShareRow key={b.id} baby={b} share={byBaby.get(b.id)} enabled={enabled} />
        ))}
      </ul>
      <div className="border-t border-line pt-4">
        <JoinByLink />
      </div>
    </>
  );
}
