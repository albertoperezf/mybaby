"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui";
import { useT } from "@/i18n";
import { secretFromInvite } from "./crypto";

/** Joins a shared baby from a pasted invite link, for installed apps that cannot be opened from a link. */
export function JoinByLink() {
  const t = useT();
  const router = useRouter();
  const [text, setText] = useState("");
  const [invalid, setInvalid] = useState(false);

  function go() {
    const secret = secretFromInvite(text);
    setInvalid(secret === null);
    if (secret) router.push(`/join#s=${secret}`);
  }

  return (
    <div className="flex flex-col gap-2">
      <h3 className="font-semibold">{t("join.pasteTitle")}</h3>
      <p className="text-sm text-muted">{t("join.pasteHint")}</p>
      <input
        value={text}
        name="invite-link"
        id="join-invite-link"
        onChange={(e) => {
          setText(e.target.value);
          setInvalid(false);
        }}
        aria-label={t("join.pasteLabel")}
        placeholder="https://…/join#s=…"
        inputMode="url"
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="min-h-12 w-full rounded-2xl border border-control bg-surface px-3 text-sm"
      />
      {invalid && (
        <p role="alert" className="text-sm font-medium text-danger">
          {t("join.pasteInvalid")}
        </p>
      )}
      <Button disabled={text.trim() === ""} onClick={go}>
        {t("join.pasteCta")}
      </Button>
    </div>
  );
}
