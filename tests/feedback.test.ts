import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { GET, POST } from "@/app/api/feedback/route";
import { buildIssue, feedbackSchema, resetFeedbackCache } from "@/server/feedback";

let ip = 0;
const post = (body: unknown, headers: Record<string, string> = {}) =>
  POST(
    new Request("https://app.test/api/feedback", {
      method: "POST",
      headers: { "content-type": "application/json", host: "app.test", origin: "https://app.test", "x-forwarded-for": `10.1.0.${++ip}`, ...headers },
      body: JSON.stringify(body),
    }),
  );
const valid = { kind: "bug", message: "The diaper button does nothing", email: "", website: "" };

function githubMock(opts: { private?: boolean; issueStatus?: number[] } = {}) {
  const statuses = [...(opts.issueStatus ?? [201])];
  const calls: { url: string; init?: RequestInit }[] = [];
  const fn = vi.fn(async (url: string, init?: RequestInit) => {
    calls.push({ url, init });
    if (url.endsWith("/issues")) return new Response("{}", { status: statuses.shift() ?? 201 });
    return new Response(JSON.stringify({ private: opts.private ?? true }), { status: 200 });
  });
  vi.stubGlobal("fetch", fn);
  return calls;
}

describe("feedback issue text", () => {
  it("quotes the message, defuses mentions and HTML, and keeps the email copyable", () => {
    const issue = buildIssue({
      kind: "idea",
      message: "Please add twins mode @octocat\n<img src=x onerror=alert(1)>\nThanks",
      email: "parent@example.com",
      details: { version: "0.1.0+abc1234", browser: "Safari | iOS", route: "/app" },
    });
    expect(issue.title).toBe("[Idea] Please add twins mode @\u200boctocat");
    expect(issue.labels).toEqual(["enhancement"]);
    expect(issue.body).toContain("**Reply to:** `parent@example.com`");
    expect(issue.body).toContain("> Please add twins mode @\u200boctocat");
    expect(issue.body).toContain("> &lt;img src=x onerror=alert(1)&gt;");
    expect(issue.body).not.toContain("<img");
    expect(issue.body).toContain("| Browser and system | Safari \\| iOS |");
    expect(issue.body).not.toContain("| Error |");
  });

  it("shortens long titles and marks a missing email", () => {
    const issue = buildIssue({ kind: "bug", message: "x".repeat(200) });
    expect(issue.title.length).toBeLessThanOrEqual(80);
    expect(issue.title.endsWith("…")).toBe(true);
    expect(issue.body).toContain("_no email left_");
    expect(issue.labels).toEqual(["bug"]);
  });

  it("validates input", () => {
    expect(feedbackSchema.safeParse({ ...valid, message: "short" }).success).toBe(false);
    expect(feedbackSchema.safeParse({ ...valid, email: "not-an-email" }).success).toBe(false);
    expect(feedbackSchema.safeParse({ ...valid, kind: "spam" }).success).toBe(false);
    expect(feedbackSchema.safeParse({ ...valid, details: { browser: "x".repeat(301) } }).success).toBe(false);
    expect(feedbackSchema.safeParse({ ...valid, email: "a@b.co" }).success).toBe(true);
  });
});

describe("/api/feedback", () => {
  beforeEach(() => {
    resetFeedbackCache();
    vi.stubEnv("SYNC_STORE", "memory");
    vi.stubEnv("FEEDBACK_GITHUB_TOKEN", "github_pat_test");
    vi.stubEnv("FEEDBACK_REPO", "owner/private-repo");
    vi.stubEnv("FEEDBACK_EMAIL", "");
  });
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("files a private issue with the right label and token", async () => {
    const calls = githubMock();
    const res = await post({ ...valid, email: "parent@example.com", details: { version: "1" } });
    expect(res.status).toBe(200);
    const issue = calls.find((c) => c.url.endsWith("/issues"))!;
    expect(issue.url).toBe("https://api.github.com/repos/owner/private-repo/issues");
    expect((issue.init?.headers as Record<string, string>).authorization).toBe("Bearer github_pat_test");
    expect(JSON.parse(String(issue.init?.body))).toMatchObject({ title: "[Problem] The diaper button does nothing", labels: ["bug"] });
  });

  it("retries without labels when GitHub rejects them", async () => {
    const calls = githubMock({ issueStatus: [422, 201] });
    expect((await post(valid)).status).toBe(200);
    const issues = calls.filter((c) => c.url.endsWith("/issues"));
    expect(issues).toHaveLength(2);
    expect(JSON.parse(String(issues[1].init?.body)).labels).toBeUndefined();
  });

  it("refuses to file into a public repo", async () => {
    const calls = githubMock({ private: false });
    expect((await post(valid)).status).toBe(503);
    expect(calls.some((c) => c.url.endsWith("/issues"))).toBe(false);
    expect(await (await GET()).json()).toEqual({ enabled: false, email: null });
  });

  it("is off without configuration and offers the fallback email", async () => {
    vi.stubEnv("FEEDBACK_GITHUB_TOKEN", "");
    vi.stubEnv("FEEDBACK_EMAIL", "hello@example.com");
    githubMock();
    expect((await post(valid)).status).toBe(503);
    expect(await (await GET()).json()).toEqual({ enabled: false, email: "hello@example.com" });
  });

  it("drops bot submissions quietly and rejects bad or foreign requests", async () => {
    const calls = githubMock();
    expect((await post({ ...valid, website: "http://spam.example" })).status).toBe(200);
    expect(calls).toHaveLength(0);
    expect((await post({ ...valid, message: "hi" })).status).toBe(400);
    expect((await post(valid, { origin: "https://evil.example" })).status).toBe(403);
  });

  it("limits each caller to a few messages an hour", async () => {
    githubMock();
    const same = { "x-forwarded-for": "10.9.9.9" };
    const statuses = [];
    for (let i = 0; i < 6; i++) statuses.push((await post(valid, same)).status);
    expect(statuses).toEqual([200, 200, 200, 200, 200, 429]);
  });
});
