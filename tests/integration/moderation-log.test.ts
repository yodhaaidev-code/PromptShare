import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, createTestUser, createTestProfile, deleteTestUser, type TestUser } from "./helpers";

describe("moderation_log access control", () => {
  let user: TestUser;

  beforeAll(async () => {
    user = await createTestUser("modlog");
    await createTestProfile(user.userId);
  });

  afterAll(async () => {
    await deleteTestUser(user.userId);
  });

  it("no client SELECT — not even the row's own subject can read it", async () => {
    const { error } = await user.client.from("moderation_log").select("*");
    expect(error).not.toBeNull();
  });

  it("no client INSERT — only /api/prompts/analyze (service-role) can write here", async () => {
    const { error } = await user.client.from("moderation_log").insert({
      user_id: user.userId,
      target_tool: "claude",
      verdict: "rejected_content",
      category: "vulgar",
      reason: "test",
    });
    expect(error).not.toBeNull();
  });

  it("service-role can insert and read", async () => {
    const admin = adminClient();
    const { error: insertError } = await admin.from("moderation_log").insert({
      user_id: user.userId,
      target_tool: "claude",
      verdict: "rejected_content",
      category: "vulgar",
      reason: "test rejection",
      submitted_title: "bad title",
      submitted_body: "bad body",
    });
    expect(insertError).toBeNull();

    const { data, error: selectError } = await admin
      .from("moderation_log")
      .select("*")
      .eq("user_id", user.userId);
    expect(selectError).toBeNull();
    expect(data?.length).toBeGreaterThan(0);
  });

  it("redacts content for the sexual_minors category — load-bearing CHECK constraint", async () => {
    const admin = adminClient();
    const { error } = await admin.from("moderation_log").insert({
      user_id: user.userId,
      target_tool: "claude",
      verdict: "rejected_content",
      category: "sexual_minors",
      reason: "zero tolerance category",
      submitted_title: "this should never be allowed to persist",
      submitted_body: "neither should this",
    });
    // The CHECK constraint rejects the row entirely if content is present
    // alongside this category — the caller (the analyze route) must pass
    // NULL for both fields, not rely on a separate redaction step.
    expect(error).not.toBeNull();
  });

  it("allows sexual_minors rows when content fields are NULL", async () => {
    const admin = adminClient();
    const { error } = await admin.from("moderation_log").insert({
      user_id: user.userId,
      target_tool: "claude",
      verdict: "rejected_content",
      category: "sexual_minors",
      reason: "zero tolerance category",
      submitted_title: null,
      submitted_body: null,
    });
    expect(error).toBeNull();
  });
});

describe("rate_limits access control", () => {
  it("no client access in either direction", async () => {
    const user = await createTestUser("ratelimit");
    const { error: selectError } = await user.client.from("rate_limits").select("*");
    expect(selectError).not.toBeNull();

    const { error: insertError } = await user.client.from("rate_limits").insert({
      user_id: user.userId,
      action: "analyze",
      window_start: new Date().toISOString(),
    });
    expect(insertError).not.toBeNull();
    await deleteTestUser(user.userId);
  });

  it("service-role can read and write", async () => {
    const admin = adminClient();
    const user = await createTestUser("ratelimit-admin");
    await createTestProfile(user.userId);
    const { error } = await admin.from("rate_limits").insert({
      user_id: user.userId,
      action: "analyze",
      window_start: new Date().toISOString(),
    });
    expect(error).toBeNull();
    await deleteTestUser(user.userId);
  });
});
