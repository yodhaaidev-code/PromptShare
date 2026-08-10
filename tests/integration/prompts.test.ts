import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  createTestPrompt,
  createTestUser,
  createTestProfile,
  deleteTestUser,
  type TestUser,
} from "./helpers";

describe("prompts RLS", () => {
  let owner: TestUser;
  let other: TestUser;

  beforeAll(async () => {
    owner = await createTestUser("prompts-owner");
    other = await createTestUser("prompts-other");
    await createTestProfile(owner.userId);
    await createTestProfile(other.userId);
  });

  afterAll(async () => {
    await deleteTestUser(owner.userId);
    await deleteTestUser(other.userId);
  });

  it("has no client-facing INSERT — the whole point of the design", async () => {
    const { error } = await owner.client.from("prompts").insert({
      user_id: owner.userId,
      title: "Should never land",
      body: "Bypassing the safety check.",
      source_format: "raw",
      target_tool: "claude",
    });
    expect(error).not.toBeNull();
  });

  it("has no client-facing UPDATE, even on your own prompt", async () => {
    const prompt = await createTestPrompt(owner.userId);
    const { error } = await owner.client
      .from("prompts")
      .update({ title: "Edited without going through /api/prompts/analyze" })
      .eq("id", prompt.id);
    expect(error).not.toBeNull();
  });

  it("is publicly readable when published", async () => {
    const prompt = await createTestPrompt(owner.userId, { title: "Findable prompt" });
    const { data } = await other.client
      .from("prompts")
      .select("title")
      .eq("id", prompt.id)
      .single();
    expect(data?.title).toBe("Findable prompt");
  });

  it("lets the owner delete their own prompt", async () => {
    const prompt = await createTestPrompt(owner.userId);
    const { error } = await owner.client.from("prompts").delete().eq("id", prompt.id);
    expect(error).toBeNull();

    const admin = adminClient();
    const { data } = await admin.from("prompts").select("id").eq("id", prompt.id).maybeSingle();
    expect(data).toBeNull();
  });

  it("blocks a non-owner from deleting someone else's prompt", async () => {
    const prompt = await createTestPrompt(owner.userId);
    const { error } = await other.client.from("prompts").delete().eq("id", prompt.id);
    // RLS makes the row invisible to the delete, not an explicit error —
    // Postgres reports 0 rows affected rather than a permission error here,
    // so the meaningful assertion is that the row still exists afterward.
    expect(error).toBeNull();

    const admin = adminClient();
    const { data } = await admin.from("prompts").select("id").eq("id", prompt.id).maybeSingle();
    expect(data).not.toBeNull();
  });

  it("only the service-role (the write route's identity) can actually create a prompt", async () => {
    const admin = adminClient();
    const { error } = await admin.from("prompts").insert({
      user_id: owner.userId,
      title: "Created via service-role, as /api/prompts does",
      body: "This simulates the write route after /analyze already approved it.",
      source_format: "raw",
      target_tool: "claude",
    });
    expect(error).toBeNull();
  });

  it("enforces the 20,000 character cap on body", async () => {
    const admin = adminClient();
    const { error } = await admin.from("prompts").insert({
      user_id: owner.userId,
      title: "Too long",
      body: "a".repeat(20001),
      source_format: "raw",
      target_tool: "claude",
    });
    expect(error).not.toBeNull();
  });

  it("accepts exactly 20,000 characters", async () => {
    const admin = adminClient();
    const { error } = await admin.from("prompts").insert({
      user_id: owner.userId,
      title: "Exactly at the limit",
      body: "a".repeat(20000),
      source_format: "raw",
      target_tool: "claude",
    });
    expect(error).toBeNull();
  });

  describe("increment_download_count", () => {
    it("increments via the RPC without needing an UPDATE grant", async () => {
      const prompt = await createTestPrompt(owner.userId);
      expect(prompt.download_count).toBe(0);

      // Anonymous-equivalent: same anon-key client, no auth header needed —
      // downloads must work for logged-out visitors.
      const { error } = await other.client.rpc("increment_download_count", {
        p_prompt_id: prompt.id,
      });
      expect(error).toBeNull();

      const admin = adminClient();
      const { data } = await admin
        .from("prompts")
        .select("download_count")
        .eq("id", prompt.id)
        .single();
      expect(data?.download_count).toBe(1);
    });

    it("does not let the RPC be abused as a general prompt-update backdoor", async () => {
      // The function signature only accepts a prompt id — there is no way
      // to pass arbitrary column values through it. This test documents
      // that guarantee rather than exercising a specific attack.
      const prompt = await createTestPrompt(owner.userId);
      await owner.client.rpc("increment_download_count", { p_prompt_id: prompt.id });

      const admin = adminClient();
      const { data } = await admin.from("prompts").select("title").eq("id", prompt.id).single();
      expect(data?.title).toBe(prompt.title); // untouched
    });
  });
});
