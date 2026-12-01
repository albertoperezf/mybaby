import { createIssue, buildIssue, feedbackEmail, feedbackSchema, getFeedbackConfig, repoIsPrivate } from "@/server/feedback";
import { guardAppRequest, json } from "@/server/push";
import { RATE_RULES, rateLimited } from "@/server/rate-limit";

export const dynamic = "force-dynamic";

/** Whether the in-app form can file issues here, plus an optional email to use otherwise. */
export async function GET() {
  const cfg = getFeedbackConfig();
  return json({ enabled: cfg ? await repoIsPrivate(cfg) : false, email: feedbackEmail() });
}

export async function POST(request: Request) {
  const rejected = guardAppRequest(request, 16_000);
  if (rejected) return rejected;
  const cfg = getFeedbackConfig();
  if (!cfg) return json({ error: "feedback-not-configured" }, 503);
  if (await rateLimited(request, RATE_RULES.feedback)) return json({ error: "rate-limited" }, 429, { "retry-after": "3600" });

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return json({ error: "invalid-json" }, 400);
  }
  const parsed = feedbackSchema.safeParse(body);
  if (!parsed.success) return json({ error: "invalid-body" }, 400);
  // Bots get the same answer as people, so they learn nothing.
  if (parsed.data.website) return json({ ok: true });

  if (!(await repoIsPrivate(cfg))) return json({ error: "feedback-unavailable" }, 503);
  if (!(await createIssue(cfg, buildIssue(parsed.data)))) return json({ error: "github-unavailable" }, 502);
  return json({ ok: true });
}
