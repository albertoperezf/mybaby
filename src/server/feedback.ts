import { z } from "zod";

export const FEEDBACK_KINDS = ["bug", "idea", "other"] as const;
export type FeedbackKind = (typeof FEEDBACK_KINDS)[number];

const field = z.string().trim().max(300);

export const feedbackDetailsSchema = z
  .object({
    version: field,
    browser: field,
    screen: field,
    language: field,
    theme: field,
    route: field,
    installed: field,
    error: field,
  })
  .partial();
export type FeedbackDetails = z.infer<typeof feedbackDetailsSchema>;

export const feedbackSchema = z.object({
  kind: z.enum(FEEDBACK_KINDS),
  message: z.string().trim().min(10).max(2000),
  email: z.union([z.literal(""), z.email().max(254)]).optional(),
  details: feedbackDetailsSchema.optional(),
  /** Honeypot: hidden from people, so only bots fill it in. */
  website: z.string().max(200).optional(),
});
export type FeedbackInput = z.infer<typeof feedbackSchema>;

const KIND_TITLE: Record<FeedbackKind, string> = { bug: "Problem", idea: "Idea", other: "Other" };
const KIND_LABEL: Record<FeedbackKind, string> = { bug: "bug", idea: "enhancement", other: "question" };
const DETAIL_NAMES: [keyof FeedbackDetails, string][] = [
  ["version", "App version"],
  ["browser", "Browser and system"],
  ["screen", "Screen"],
  ["language", "Language"],
  ["theme", "Theme"],
  ["installed", "Installed app"],
  ["route", "Screen in the app"],
  ["error", "Error"],
];

/** Stops @mentions from pinging people and HTML from rendering; the text stays readable. */
function neutralize(s: string): string {
  return s.replace(/@/g, "@\u200b").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

const cell = (s: string) => neutralize(s).replace(/\|/g, "\\|").replace(/\s+/g, " ");

export function buildIssue(input: FeedbackInput): { title: string; body: string; labels: string[] } {
  const firstLine = input.message.split(/\r?\n/).find((l) => l.trim())?.trim() ?? "";
  const short = firstLine.length > 70 ? `${firstLine.slice(0, 69)}…` : firstLine;
  const quote = input.message
    .split(/\r?\n/)
    .map((line) => `> ${neutralize(line)}`)
    .join("\n");
  const rows = DETAIL_NAMES.filter(([key]) => input.details?.[key]).map(([key, name]) => `| ${name} | ${cell(input.details![key]!)} |`);

  const body = [
    `**Type:** ${KIND_TITLE[input.kind]}`,
    // A code span keeps the address copyable and stops it from being read as a mention.
    `**Reply to:** ${input.email ? `\`${input.email}\`` : "_no email left_"}`,
    "",
    quote,
    ...(rows.length ? ["", "<details><summary>Technical details</summary>", "", "| | |", "|---|---|", ...rows, "", "</details>"] : []),
    "",
    "_Sent from the in-app feedback form._",
  ].join("\n");

  return { title: `[${KIND_TITLE[input.kind]}] ${neutralize(short)}`, body, labels: [KIND_LABEL[input.kind]] };
}

export interface FeedbackConfig {
  token: string;
  repo: string;
}

export function getFeedbackConfig(): FeedbackConfig | null {
  const token = process.env.FEEDBACK_GITHUB_TOKEN?.trim();
  const repo = process.env.FEEDBACK_REPO?.trim();
  return token && repo && /^[\w.-]+\/[\w.-]+$/.test(repo) ? { token, repo } : null;
}

/** Shown as a fallback contact when the issue form is off. */
export function feedbackEmail(): string | null {
  const email = process.env.FEEDBACK_EMAIL?.trim();
  return email && z.email().safeParse(email).success ? email : null;
}

const github = (cfg: FeedbackConfig, path: string, init?: RequestInit) =>
  fetch(`https://api.github.com/repos/${cfg.repo}${path}`, {
    ...init,
    headers: {
      accept: "application/vnd.github+json",
      authorization: `Bearer ${cfg.token}`,
      "x-github-api-version": "2022-11-28",
      "user-agent": "mybabylog-feedback",
      ...(init?.body ? { "content-type": "application/json" } : {}),
    },
    cache: "no-store",
    signal: AbortSignal.timeout(8000),
  });

let visibility: { repo: string; private: boolean; at: number } | null = null;

/**
 * Feedback can hold an email address and personal details, so it is only filed into a private repo.
 * Unknown (GitHub unreachable) counts as not private. Cached for 10 minutes.
 */
export async function repoIsPrivate(cfg: FeedbackConfig, now = Date.now()): Promise<boolean> {
  if (visibility && visibility.repo === cfg.repo && now - visibility.at < 10 * 60_000) return visibility.private;
  try {
    const res = await github(cfg, "");
    if (!res.ok) return false;
    const data = (await res.json()) as { private?: unknown };
    visibility = { repo: cfg.repo, private: data.private === true, at: now };
    return visibility.private;
  } catch {
    return false;
  }
}

export function resetFeedbackCache(): void {
  visibility = null;
}

export async function createIssue(cfg: FeedbackConfig, issue: ReturnType<typeof buildIssue>): Promise<boolean> {
  try {
    let res = await github(cfg, "/issues", { method: "POST", body: JSON.stringify(issue) });
    // A token that may not apply labels (or a missing label) still files the issue.
    if (res.status === 422 || res.status === 403) {
      res = await github(cfg, "/issues", { method: "POST", body: JSON.stringify({ title: issue.title, body: issue.body }) });
    }
    return res.ok;
  } catch {
    return false;
  }
}
