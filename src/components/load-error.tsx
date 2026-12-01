"use client";

import { MessageSquare, RefreshCw, TriangleAlert } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { FeedbackSheet } from "@/features/feedback/feedback-sheet";
import { useT } from "@/i18n";
import { Button } from "./ui";

export type LoadProblem = "storage" | "generic" | "slow";

// What IndexedDB and Dexie throw when the browser can't open or read the local database.
const STORAGE_ERRORS = new Set([
  "OpenFailedError",
  "DatabaseClosedError",
  "MissingAPIError",
  "InvalidStateError",
  "QuotaExceededError",
  "UnknownError",
  "VersionError",
  "AbortError",
]);

export function problemOf(error: unknown): LoadProblem {
  const name = error instanceof Error || error instanceof DOMException ? error.name : "";
  return STORAGE_ERRORS.has(name) ? "storage" : "generic";
}

/** Shown instead of a blank screen when the local data can't be loaded, with a way to try again. */
export function LoadError({ problem, retry, error }: { problem: LoadProblem; retry?: () => void; error?: unknown }) {
  const t = useT();
  const heading = useRef<HTMLHeadingElement>(null);
  const [reporting, setReporting] = useState(false);
  useEffect(() => heading.current?.focus(), []);

  const title = problem === "storage" ? t("error.storageTitle") : problem === "slow" ? t("error.slowTitle") : t("error.title");
  const hint = problem === "generic" ? t("error.hint") : t("error.storageHint");
  const detail = error instanceof Error || error instanceof DOMException ? `${error.name}: ${error.message}` : "";

  return (
    <>
      <div role="alert" className="mx-auto flex max-w-md flex-col items-center gap-4 px-6 py-16 text-center">
        <span aria-hidden className="grid size-14 place-items-center rounded-full bg-surface2 text-warn">
          <TriangleAlert className="size-7" />
        </span>
        <h1 ref={heading} tabIndex={-1} className="text-2xl font-extrabold tracking-tight outline-none">
          {title}
        </h1>
        <p className="text-muted">{hint}</p>
        <div className="flex flex-wrap justify-center gap-2">
          {retry && (
            <Button variant="primary" onClick={retry}>
              <RefreshCw aria-hidden className="size-5" />
              {t("error.retry")}
            </Button>
          )}
          <Button variant={retry ? "secondary" : "primary"} onClick={() => window.location.reload()}>
            {t("error.reload")}
          </Button>
        </div>
        <Button variant="ghost" onClick={() => setReporting(true)}>
          <MessageSquare aria-hidden className="size-5" />
          {t("error.report")}
        </Button>
      </div>
      <FeedbackSheet open={reporting} onClose={() => setReporting(false)} error={`${problem}${detail ? ` · ${detail}` : ""}`} />
    </>
  );
}
