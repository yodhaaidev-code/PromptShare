import { afterAll, beforeAll, describe, expect, it } from "vitest";
import {
  adminClient,
  createTestPrompt,
  createTestUser,
  createTestProfile,
  deleteTestUser,
  type TestUser,
} from "./helpers";

const admin = adminClient();

async function rate(promptId: string, raterId: string, value: number) {
  const { error } = await admin.from("ratings").insert({ prompt_id: promptId, user_id: raterId, value });
  if (error) throw error;
}

describe("leaderboard()", () => {
  let prolificGood: TestUser; // many posts, well rated -> highest score
  let oneHitWonder: TestUser; // one post, well rated, few downloads
  let noPosts: TestUser; // never appears
  let rater: TestUser;

  beforeAll(async () => {
    prolificGood = await createTestUser("lb-prolific");
    oneHitWonder = await createTestUser("lb-onehit");
    noPosts = await createTestUser("lb-noposts");
    rater = await createTestUser("lb-rater");
    await Promise.all([
      createTestProfile(prolificGood.userId, `prolific_${prolificGood.userId.slice(0, 6)}`),
      createTestProfile(oneHitWonder.userId, `onehit_${oneHitWonder.userId.slice(0, 6)}`),
      createTestProfile(noPosts.userId, `noposts_${noPosts.userId.slice(0, 6)}`),
      createTestProfile(rater.userId),
    ]);

    for (let i = 0; i < 5; i++) {
      const p = await createTestPrompt(prolificGood.userId, { title: `Prolific ${i}` });
      await admin.from("prompts").update({ download_count: 200 }).eq("id", p.id);
      await rate(p.id, rater.userId, 5);
    }

    const single = await createTestPrompt(oneHitWonder.userId, { title: "One hit" });
    await admin.from("prompts").update({ download_count: 3 }).eq("id", single.id);
    await rate(single.id, rater.userId, 5);
  });

  afterAll(async () => {
    await Promise.all(
      [prolificGood, oneHitWonder, noPosts, rater].map((u) => deleteTestUser(u.userId)),
    );
  });

  it("never lists a user with zero published prompts", async () => {
    const { data } = await admin.rpc("leaderboard", {});
    expect(data?.some((row) => row.user_id === noPosts.userId)).toBe(false);
  });

  it("ranks a prolific well-rated poster above a one-hit-wonder with the same rating", async () => {
    const { data } = await admin.rpc("leaderboard", {});
    const prolificRow = data?.find((r) => r.user_id === prolificGood.userId);
    const oneHitRow = data?.find((r) => r.user_id === oneHitWonder.userId);

    expect(prolificRow).toBeDefined();
    expect(oneHitRow).toBeDefined();
    expect(prolificRow!.post_count).toBe(5);
    expect(oneHitRow!.post_count).toBe(1);
    // Both avg 5.0, but the formula rewards post_count and downloads too.
    expect(Number(prolificRow!.score)).toBeGreaterThan(Number(oneHitRow!.score));
    expect(prolificRow!.rank).toBeLessThan(oneHitRow!.rank);
  });

  it("aggregates total_downloads and post_count correctly across multiple prompts", async () => {
    const { data } = await admin.rpc("leaderboard", {});
    const row = data?.find((r) => r.user_id === prolificGood.userId);
    expect(row?.post_count).toBe(5);
    expect(row?.total_downloads).toBe(1000); // 5 x 200
  });

  it("filtering by p_user_id returns that user's real rank, not rank 1 within the filtered set", async () => {
    const { data: full } = await admin.rpc("leaderboard", {});
    const oneHitFullRank = full?.find((r) => r.user_id === oneHitWonder.userId)?.rank;

    const { data: filtered } = await admin.rpc("leaderboard", { p_user_id: oneHitWonder.userId });
    expect(filtered).toHaveLength(1);
    expect(filtered?.[0]?.rank).toBe(oneHitFullRank);
    expect(filtered?.[0]?.rank).not.toBe(1);
  });

  it("returns an empty array for a user with no published prompts", async () => {
    const { data, error } = await admin.rpc("leaderboard", { p_user_id: noPosts.userId });
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });

  it("is callable by a fully anonymous client", async () => {
    const anon = await createTestUser("lb-anon-check");
    const { error } = await anon.client.rpc("leaderboard", {});
    expect(error).toBeNull();
    await deleteTestUser(anon.userId);
  });
});
