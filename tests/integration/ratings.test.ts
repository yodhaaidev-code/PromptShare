import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  createTestPrompt,
  createTestUser,
  createTestProfile,
  deleteTestUser,
  type TestUser,
} from "./helpers";

describe("ratings RLS", () => {
  let owner: TestUser;
  let rater: TestUser;

  beforeAll(async () => {
    owner = await createTestUser("ratings-owner");
    rater = await createTestUser("ratings-rater");
    await createTestProfile(owner.userId);
    await createTestProfile(rater.userId);
  });

  afterAll(async () => {
    await deleteTestUser(owner.userId);
    await deleteTestUser(rater.userId);
  });

  it("blocks a poster from rating their own prompt", async () => {
    const prompt = await createTestPrompt(owner.userId);
    const { error } = await owner.client
      .from("ratings")
      .insert({ prompt_id: prompt.id, user_id: owner.userId, value: 5 });
    expect(error).not.toBeNull();
  });

  it("lets someone else rate the prompt", async () => {
    const prompt = await createTestPrompt(owner.userId);
    const { error } = await rater.client
      .from("ratings")
      .insert({ prompt_id: prompt.id, user_id: rater.userId, value: 4 });
    expect(error).toBeNull();
  });

  it("lets a user change their own rating (update, not a duplicate row)", async () => {
    const prompt = await createTestPrompt(owner.userId);
    await rater.client
      .from("ratings")
      .insert({ prompt_id: prompt.id, user_id: rater.userId, value: 2 });

    const { error } = await rater.client
      .from("ratings")
      .update({ value: 5 })
      .eq("prompt_id", prompt.id)
      .eq("user_id", rater.userId);
    expect(error).toBeNull();

    const admin = adminClient();
    const { data } = await admin
      .from("ratings")
      .select("value")
      .eq("prompt_id", prompt.id)
      .eq("user_id", rater.userId);
    expect(data).toHaveLength(1);
    expect(data?.[0]?.value).toBe(5);
  });

  it("blocks a second distinct rating row for the same prompt+user (UNIQUE)", async () => {
    const prompt = await createTestPrompt(owner.userId);
    await rater.client
      .from("ratings")
      .insert({ prompt_id: prompt.id, user_id: rater.userId, value: 3 });

    const { error } = await rater.client
      .from("ratings")
      .insert({ prompt_id: prompt.id, user_id: rater.userId, value: 5 });
    expect(error).not.toBeNull();
  });

  it("blocks rating on behalf of another user", async () => {
    const prompt = await createTestPrompt(owner.userId);
    const { error } = await rater.client
      .from("ratings")
      .insert({ prompt_id: prompt.id, user_id: owner.userId, value: 5 });
    expect(error).not.toBeNull();
  });

  it("blocks value outside 1-5", async () => {
    const prompt = await createTestPrompt(owner.userId);
    const { error } = await rater.client
      .from("ratings")
      .insert({ prompt_id: prompt.id, user_id: rater.userId, value: 6 });
    expect(error).not.toBeNull();
  });

  it("blocks deleting someone else's rating", async () => {
    const prompt = await createTestPrompt(owner.userId);
    await rater.client
      .from("ratings")
      .insert({ prompt_id: prompt.id, user_id: rater.userId, value: 4 });

    const { error } = await owner.client
      .from("ratings")
      .delete()
      .eq("prompt_id", prompt.id)
      .eq("user_id", rater.userId);
    expect(error).toBeNull(); // no error, but also no effect — RLS hides the row

    const admin = adminClient();
    const { data } = await admin
      .from("ratings")
      .select("id")
      .eq("prompt_id", prompt.id)
      .eq("user_id", rater.userId)
      .maybeSingle();
    expect(data).not.toBeNull();
  });

  it("ratings are publicly readable (needed for the aggregate shown on cards)", async () => {
    const prompt = await createTestPrompt(owner.userId);
    await rater.client
      .from("ratings")
      .insert({ prompt_id: prompt.id, user_id: rater.userId, value: 5 });

    const anonLike = await createTestUser("ratings-reader");
    const { data, error } = await anonLike.client
      .from("ratings")
      .select("value")
      .eq("prompt_id", prompt.id);
    expect(error).toBeNull();
    expect(data).toHaveLength(1);
    await deleteTestUser(anonLike.userId);
  });
});
