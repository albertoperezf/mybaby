"use client";

import type { FeedbackDetails, FeedbackKind } from "@/server/feedback";

export type { FeedbackDetails, FeedbackKind };

export interface FeedbackServerConfig {
  enabled: boolean;
  email: string | null;
}

/** null when offline or the server can't be reached. */
export async function fetchFeedbackConfig(): Promise<FeedbackServerConfig | null> {
  try {
    const res = await fetch("/api/feedback", { cache: "no-store" });
    if (!res.ok) return null;
    return (await res.json()) as FeedbackServerConfig;
  } catch {
    return null;
  }
}

/** Only what helps reproduce a problem; nothing from the baby's records. */
export function collectDetails(error?: string): FeedbackDetails {
  const html = document.documentElement;
  return {
    version: process.env.NEXT_PUBLIC_APP_VERSION,
    browser: navigator.userAgent.slice(0, 300),
    screen: `${window.innerWidth}×${window.innerHeight} @${window.devicePixelRatio}x`,
    language: `${html.lang || "?"} (${navigator.language})`,
    theme: html.dataset.theme ?? "light",
    installed: window.matchMedia("(display-mode: standalone)").matches ? "yes" : "no",
    route: window.location.pathname,
    ...(error ? { error: error.slice(0, 300) } : {}),
  };
}

export type SendResult = "ok" | "rate-limited" | "failed";

export async function sendFeedback(payload: {
  kind: FeedbackKind;
  message: string;
  email: string;
  details?: FeedbackDetails;
  website: string;
}): Promise<SendResult> {
  try {
    const res = await fetch("/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(payload),
    });
    if (res.ok) return "ok";
    return res.status === 429 ? "rate-limited" : "failed";
  } catch {
    return "failed";
  }
}

const DRAFT_KEY = "mbl-feedback-draft";
export interface FeedbackDraft {
  kind: FeedbackKind;
  message: string;
  email: string;
}

export function loadDraft(): FeedbackDraft | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEY);
    return raw ? (JSON.parse(raw) as FeedbackDraft) : null;
  } catch {
    return null;
  }
}

export function saveDraft(draft: FeedbackDraft | null): void {
  try {
    if (draft && (draft.message.trim() || draft.email.trim())) localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(DRAFT_KEY);
  } catch {
    // storage blocked: the draft just isn't kept
  }
}
