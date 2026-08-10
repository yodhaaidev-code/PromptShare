import { beforeEach, describe, expect, it, vi } from "vitest";

const SUBJECT = {
  userId: "user-1",
  title: "Cold outreach email",
  body: "Write a short, blunt cold email...",
  targetTool: "claude",
  suggestedLabels: ["cold-outreach", "sales", "short-form"],
};

beforeEach(() => {
  vi.stubEnv("PROMPT_APPROVAL_SECRET", "test-secret-do-not-use-in-prod");
  vi.resetModules();
});

describe("approval-token", () => {
  it("a freshly issued token verifies against the same content", async () => {
    const { issueApprovalToken, verifyApprovalToken } = await import("./approval-token");
    const { token, expiresAt } = issueApprovalToken(SUBJECT);
    expect(verifyApprovalToken({ ...SUBJECT, token, expiresAt })).toBe(true);
  });

  it("rejects a token if the body changed after approval", async () => {
    const { issueApprovalToken, verifyApprovalToken } = await import("./approval-token");
    const { token, expiresAt } = issueApprovalToken(SUBJECT);
    expect(
      verifyApprovalToken({ ...SUBJECT, body: SUBJECT.body + " extra", token, expiresAt }),
    ).toBe(false);
  });

  it("rejects a token if the title changed after approval", async () => {
    const { issueApprovalToken, verifyApprovalToken } = await import("./approval-token");
    const { token, expiresAt } = issueApprovalToken(SUBJECT);
    expect(verifyApprovalToken({ ...SUBJECT, title: "Different title", token, expiresAt })).toBe(
      false,
    );
  });

  it("rejects a token if the target tool changed after approval", async () => {
    const { issueApprovalToken, verifyApprovalToken } = await import("./approval-token");
    const { token, expiresAt } = issueApprovalToken(SUBJECT);
    expect(
      verifyApprovalToken({ ...SUBJECT, targetTool: "chatgpt", token, expiresAt }),
    ).toBe(false);
  });

  it("is insensitive to suggestedLabels order", async () => {
    const { issueApprovalToken, verifyApprovalToken } = await import("./approval-token");
    const { token, expiresAt } = issueApprovalToken(SUBJECT);
    const reordered = { ...SUBJECT, suggestedLabels: [...SUBJECT.suggestedLabels].reverse() };
    expect(verifyApprovalToken({ ...reordered, token, expiresAt })).toBe(true);
  });

  it("rejects a token if the suggested labels were tampered with — closes the picked-not-typed bypass", async () => {
    const { issueApprovalToken, verifyApprovalToken } = await import("./approval-token");
    const { token, expiresAt } = issueApprovalToken(SUBJECT);
    expect(
      verifyApprovalToken({
        ...SUBJECT,
        suggestedLabels: [...SUBJECT.suggestedLabels, "an-injected-label"],
        token,
        expiresAt,
      }),
    ).toBe(false);
  });

  it("rejects a token issued for a different user — closes the direct-call bypass", async () => {
    const { issueApprovalToken, verifyApprovalToken } = await import("./approval-token");
    const { token, expiresAt } = issueApprovalToken(SUBJECT);
    expect(
      verifyApprovalToken({ ...SUBJECT, userId: "attacker", token, expiresAt }),
    ).toBe(false);
  });

  it("rejects an expired token even with unchanged content", async () => {
    const { issueApprovalToken, verifyApprovalToken } = await import("./approval-token");
    const { token } = issueApprovalToken(SUBJECT);
    expect(verifyApprovalToken({ ...SUBJECT, token, expiresAt: Date.now() - 1 })).toBe(false);
  });

  it("rejects a garbage token string", async () => {
    const { verifyApprovalToken } = await import("./approval-token");
    expect(
      verifyApprovalToken({ ...SUBJECT, token: "not-a-real-token", expiresAt: Date.now() + 60_000 }),
    ).toBe(false);
  });

  it("rejects a token signed with a different secret (e.g. rotated)", async () => {
    const { issueApprovalToken } = await import("./approval-token");
    const { token, expiresAt } = issueApprovalToken(SUBJECT);

    vi.stubEnv("PROMPT_APPROVAL_SECRET", "a-different-secret");
    vi.resetModules();
    const { verifyApprovalToken } = await import("./approval-token");

    expect(verifyApprovalToken({ ...SUBJECT, token, expiresAt })).toBe(false);
  });

  it("throws clearly if the secret env var is missing, rather than silently accepting", async () => {
    vi.stubEnv("PROMPT_APPROVAL_SECRET", "");
    vi.resetModules();
    const { issueApprovalToken } = await import("./approval-token");
    expect(() => issueApprovalToken(SUBJECT)).toThrow();
  });
});
