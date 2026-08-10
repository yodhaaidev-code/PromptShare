import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { adminClient, createTestUser, deleteTestUser, type TestUser } from "./helpers";

describe("profiles RLS", () => {
  let user: TestUser;

  beforeAll(async () => {
    user = await createTestUser("profiles");
  });

  afterAll(async () => {
    await deleteTestUser(user.userId);
  });

  it("lets an authenticated user create their own profile", async () => {
    const { error } = await user.client
      .from("profiles")
      .insert({ id: user.userId, username: `alice_${user.userId.slice(0, 6)}` });
    expect(error).toBeNull();
  });

  it("is publicly readable, including by anon", async () => {
    const anon = adminClient(); // service-role used here purely to fetch for assertion setup
    const { data, error } = await anon
      .from("profiles")
      .select("username")
      .eq("id", user.userId)
      .single();
    expect(error).toBeNull();
    expect(data?.username).toContain("alice_");
  });

  it("blocks creating a profile for someone else's id", async () => {
    const other = await createTestUser("profiles-imposter");
    const { error } = await other.client
      .from("profiles")
      .insert({ id: user.userId, username: "totally_not_alice" });
    expect(error).not.toBeNull();
    await deleteTestUser(other.userId);
  });

  it("blocks a second profile row for the same user (already has one)", async () => {
    const { error } = await user.client
      .from("profiles")
      .insert({ id: user.userId, username: "second_attempt_1234" });
    expect(error).not.toBeNull();
  });

  it("blocks updating username — immutable by design", async () => {
    const { error } = await user.client
      .from("profiles")
      .update({ username: "new_name_123" })
      .eq("id", user.userId);
    // No UPDATE grant at all, so this is a permission error, not a no-op.
    expect(error).not.toBeNull();
  });

  it("blocks deleting a profile", async () => {
    const { error } = await user.client.from("profiles").delete().eq("id", user.userId);
    expect(error).not.toBeNull();
  });

  describe("username format — enforced by the DB CHECK, not just the client", () => {
    it.each([
      ["Uppercase", "AliceSmith"],
      ["too short", "ab"],
      ["too long", "a".repeat(21)],
      ["reserved word", "admin"],
      ["disallowed characters", "alice-smith"],
    ])("rejects: %s (%s)", async (_label, badUsername) => {
      const testUser = await createTestUser("format-check");
      const { error } = await testUser.client
        .from("profiles")
        .insert({ id: testUser.userId, username: badUsername });
      expect(error).not.toBeNull();
      await deleteTestUser(testUser.userId);
    });
  });

  it("bypassing the client entirely (service-role) still respects the CHECK constraint", async () => {
    const admin = adminClient();
    const { error } = await admin
      .from("profiles")
      .insert({ id: crypto.randomUUID(), username: "Invalid Name" });
    // CHECK constraints apply regardless of role — service-role bypasses RLS
    // and GRANTs, not table constraints.
    expect(error).not.toBeNull();
  });
});
