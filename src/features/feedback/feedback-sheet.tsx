"use client";

import { CheckCircle2, Mail, WifiOff } from "lucide-react";
import { useEffect, useState } from "react";
import { Button, Field, Segmented, Sheet, inputClass } from "@/components/ui";
import { useT, type MessageKey } from "@/i18n";
import {
  collectDetails,
  fetchFeedbackConfig,
  loadDraft,
  saveDraft,
  sendFeedback,
  type FeedbackKind,
  type FeedbackServerConfig,
} from "./client";

const KINDS: FeedbackKind[] = ["bug", "idea", "other"];
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Report a problem or suggest an idea. `error` pre-fills the technical details from an error screen. */
export function FeedbackSheet({ open, onClose, error }: { open: boolean; onClose: () => void; error?: string }) {
  const t = useT();
  const [kind, setKind] = useState<FeedbackKind>(() => loadDraft()?.kind ?? (error ? "bug" : "idea"));
  const [message, setMessage] = useState(() => loadDraft()?.message ?? "");
  const [email, setEmail] = useState(() => loadDraft()?.email ?? "");
  const [website, setWebsite] = useState("");
  const [includeDetails, setIncludeDetails] = useState(true);
  const [config, setConfig] = useState<FeedbackServerConfig | null | "loading">("loading");
  const [online, setOnline] = useState(() => typeof navigator === "undefined" || navigator.onLine);
  const [problem, setProblem] = useState<MessageKey | null>(null);
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);

  useEffect(() => {
    if (!open) return;
    let alive = true;
    void fetchFeedbackConfig().then((c) => alive && setConfig(c));
    const update = () => setOnline(navigator.onLine);
    window.addEventListener("online", update);
    window.addEventListener("offline", update);
    return () => {
      alive = false;
      window.removeEventListener("online", update);
      window.removeEventListener("offline", update);
    };
  }, [open, online]);

  useEffect(() => {
    if (!sent) saveDraft({ kind, message, email });
  }, [kind, message, email, sent]);

  function close() {
    setSent(false);
    setProblem(null);
    onClose();
  }

  async function submit() {
    if (sending) return;
    if (message.trim().length < 10) return setProblem("feedback.tooShort");
    if (email.trim() && !EMAIL.test(email.trim())) return setProblem("feedback.badEmail");
    setProblem(null);
    setSending(true);
    const result = await sendFeedback({
      kind,
      message: message.trim(),
      email: email.trim(),
      details: includeDetails ? collectDetails(error) : undefined,
      website,
    });
    setSending(false);
    if (result !== "ok") return setProblem(result === "rate-limited" ? "feedback.rateLimited" : "feedback.failed");
    saveDraft(null);
    setMessage("");
    setEmail("");
    setSent(true);
  }

  const enabled = config !== "loading" && config?.enabled === true;
  const mailto =
    config !== "loading" && config?.email
      ? `mailto:${config.email}?subject=${encodeURIComponent(`MyBabyLog: ${t(`feedback.kind.${kind}`)}`)}&body=${encodeURIComponent(message)}`
      : null;

  return (
    <Sheet open={open} onClose={close} title={t("feedback.title")}>
      {sent ? (
        <div role="status" className="flex flex-col items-center gap-3 py-4 text-center">
          <CheckCircle2 aria-hidden className="size-10 text-ok" />
          <p className="text-lg font-extrabold">{t("feedback.sent")}</p>
          <p className="text-sm text-muted">{t("feedback.sentHint")}</p>
          <Button variant="primary" className="mt-2 w-full" onClick={close}>
            {t("common.close")}
          </Button>
        </div>
      ) : (
        <form
          className="flex flex-col gap-4"
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void submit();
          }}
        >
          <Segmented
            label={t("feedback.kind")}
            value={kind}
            onChange={setKind}
            options={KINDS.map((k) => ({ value: k, label: t(`feedback.kind.${k}`) }))}
          />
          <Field label={t("feedback.message")} hint={t("feedback.messageHint")}>
            {(id, hintId) => (
              <textarea
                id={id}
                aria-describedby={hintId}
                className={`${inputClass} min-h-32 py-3`}
                value={message}
                maxLength={2000}
                onChange={(e) => setMessage(e.target.value)}
              />
            )}
          </Field>
          <Field label={t("feedback.email")} hint={t("feedback.emailHint")}>
            {(id, hintId) => (
              <input
                id={id}
                type="email"
                autoComplete="email"
                aria-describedby={hintId}
                className={inputClass}
                value={email}
                maxLength={254}
                onChange={(e) => setEmail(e.target.value)}
              />
            )}
          </Field>
          {/* Honeypot for bots: off-screen, skipped by keyboard and screen readers. */}
          <input
            type="text"
            name="website"
            tabIndex={-1}
            autoComplete="off"
            aria-hidden
            className="pointer-events-none absolute -left-[9999px] size-px opacity-0"
            value={website}
            onChange={(e) => setWebsite(e.target.value)}
          />
          <label className="flex items-start gap-3 rounded-2xl bg-surface2 p-3">
            <input
              type="checkbox"
              checked={includeDetails}
              onChange={(e) => setIncludeDetails(e.target.checked)}
              className="mt-0.5 size-6 shrink-0 accent-[var(--primary)]"
            />
            <span className="flex flex-col gap-0.5">
              <span className="text-sm font-semibold">{t("feedback.details")}</span>
              <span className="text-xs text-muted">{t("feedback.detailsList")}</span>
            </span>
          </label>
          <p className="text-xs text-muted">{t("feedback.privacy")}</p>

          {!online && (
            <p role="status" className="flex items-start gap-2 text-sm font-semibold">
              <WifiOff aria-hidden className="mt-0.5 size-4 shrink-0" />
              {t("feedback.offline")}
            </p>
          )}
          {online && config !== "loading" && !enabled && (
            <p role="status" className="text-sm font-semibold">
              {t("feedback.unavailable")}
            </p>
          )}
          {problem && (
            <p role="alert" className="text-sm font-semibold text-danger">
              {t(problem)}
            </p>
          )}

          {enabled || config === "loading" || !online ? (
            <Button type="submit" variant="primary" size="lg" disabled={!online || !enabled || sending}>
              {sending ? t("feedback.sending") : t("feedback.send")}
            </Button>
          ) : (
            mailto && (
              <a
                href={mailto}
                className="inline-flex min-h-16 items-center justify-center gap-2 rounded-2xl bg-primary px-6 text-xl font-bold text-primary-fg shadow-soft"
              >
                <Mail aria-hidden className="size-5" />
                {t("feedback.byEmail")}
              </a>
            )
          )}
        </form>
      )}
    </Sheet>
  );
}
