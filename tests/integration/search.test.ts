import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "@/types/database";
import { adminClient, createTestUser, createTestProfile, deleteTestUser, type TestUser } from "./helpers";

const admin = adminClient();

/** A genuinely anonymous client — no session, no Authorization override. */
function anonClient() {
  return createClient<Database>(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    { auth: { autoRefreshToken: false, persistSession: false } },
  );
}

async function publishFixture(
  userId: string,
  overrides: {
    title?: string;
    body?: string;
    target_tool?: Database["public"]["Tables"]["prompts"]["Row"]["target_tool"];
    download_count?: number;
    labels?: string[];
  } = {},
) {
  const { data: prompt, error } = await admin
    .from("prompts")
    .insert({
      user_id: userId,
      title: overrides.title ?? "Untitled",
      body: overrides.body ?? "Body text.",
      source_format: "raw",
      target_tool: overrides.target_tool ?? "claude",
      download_count: overrides.download_count ?? 0,
    })
    .select("*")
    .single();
  if (error) throw error;

  if (overrides.labels?.length) {
    const { data: tags, error: tagError } = await admin
      .from("tags")
      .upsert(
        overrides.labels.map((label) => ({ label })),
        { onConflict: "label" },
      )
      .select("id, label");
    if (tagError) throw tagError;
    const byLabel = new Map(tags.map((t) => [t.label, t.id]));
    await admin.from("prompt_tags").insert(
      overrides.labels.map((label) => ({ prompt_id: prompt.id, tag_id: byLabel.get(label)! })),
    );
  }

  return prompt;
}

describe("search_prompts", () => {
  let poster: TestUser;

  beforeAll(async () => {
    poster = await createTestUser("search-poster");
    await createTestProfile(poster.userId, `searchposter_${poster.userId.slice(0, 6)}`);
  });

  afterAll(async () => {
    await deleteTestUser(poster.userId);
  });

  it("is callable by a fully anonymous client — no session required", async () => {
    const anon = anonClient();
    const { error } = await anon.rpc("search_prompts", {});
    expect(error).toBeNull();
  });

  it("matches on title and body via full-text search", async () => {
    const marker = `xylophone${Date.now()}`;
    await publishFixture(poster.userId, {
      title: `Cold outreach with ${marker}`,
      body: "Generic body.",
    });
    await publishFixture(poster.userId, { title: "Unrelated prompt", body: "Nothing special." });

    const { data, error } = await admin.rpc("search_prompts", { p_query: marker });
    expect(error).toBeNull();
    expect(data?.length).toBe(1);
    expect(data?.[0]?.title).toContain(marker);
  });

  it("filters by target_tool", async () => {
    const marker = `toolfilter${Date.now()}`;
    await publishFixture(poster.userId, { title: marker, target_tool: "midjourney" });
    await publishFixture(poster.userId, { title: marker, target_tool: "claude" });

    const { data } = await admin.rpc("search_prompts", {
      p_query: marker,
      p_target_tool: "midjourney",
    });
    expect(data?.length).toBe(1);
    expect(data?.[0]?.target_tool).toBe("midjourney");
  });

  it("filters by tag", async () => {
    const marker = `tagfilter${Date.now()}`;
    await publishFixture(poster.userId, { title: marker, labels: ["cold-outreach"] });
    await publishFixture(poster.userId, { title: marker, labels: ["long-form"] });

    const { data } = await admin.rpc("search_prompts", { p_query: marker, p_tag: "cold-outreach" });
    expect(data?.length).toBe(1);
    expect(data?.[0]?.labels).toContain("cold-outreach");
  });

  it("computes avg_rating and rating_count correctly", async () => {
    const prompt = await publishFixture(poster.userId, { title: `Rated-${Date.now()}` });
    const raters = await Promise.all([
      createTestUser("search-rater-a"),
      createTestUser("search-rater-b"),
    ]);
    for (const r of raters) await createTestProfile(r.userId);

    await admin.from("ratings").insert([
      { prompt_id: prompt.id, user_id: raters[0].userId, value: 4 },
      { prompt_id: prompt.id, user_id: raters[1].userId, value: 2 },
    ]);

    const { data } = await admin.rpc("search_prompts", { p_query: prompt.title });
    expect(data?.[0]?.rating_count).toBe(2);
    expect(Number(data?.[0]?.avg_rating)).toBe(3);

    await Promise.all(raters.map((r) => deleteTestUser(r.userId)));
  });

  it("sorts by rating descending when requested", async () => {
    const marker = `sortrating${Date.now()}`;
    const low = await publishFixture(poster.userId, { title: `${marker} low` });
    const high = await publishFixture(poster.userId, { title: `${marker} high` });
    const rater = await createTestUser("search-sort-rater");
    await createTestProfile(rater.userId);
    await admin.from("ratings").insert([
      { prompt_id: low.id, user_id: rater.userId, value: 1 },
      { prompt_id: high.id, user_id: rater.userId, value: 5 },
    ]);

    const { data } = await admin.rpc("search_prompts", { p_query: marker, p_sort: "rating" });
    expect(data?.[0]?.id).toBe(high.id);
    expect(data?.[1]?.id).toBe(low.id);

    await deleteTestUser(rater.userId);
  });

  it("sorts by downloads descending when requested", async () => {
    const marker = `sortdl${Date.now()}`;
    const low = await publishFixture(poster.userId, { title: `${marker} low`, download_count: 1 });
    const high = await publishFixture(poster.userId, {
      title: `${marker} high`,
      download_count: 99,
    });

    const { data } = await admin.rpc("search_prompts", { p_query: marker, p_sort: "downloads" });
    expect(data?.[0]?.id).toBe(high.id);
    expect(data?.[1]?.id).toBe(low.id);
  });

  it("defaults to newest-first when there's no text query", async () => {
    const marker = `notext${Date.now()}`;
    const older = await publishFixture(poster.userId, { title: `${marker} older` });
    await new Promise((r) => setTimeout(r, 20));
    const newer = await publishFixture(poster.userId, { title: `${marker} newer` });

    const { data } = await admin.rpc("search_prompts", { p_target_tool: "claude" });
    const olderIdx = data?.findIndex((d) => d.id === older.id) ?? -1;
    const newerIdx = data?.findIndex((d) => d.id === newer.id) ?? -1;
    expect(newerIdx).toBeGreaterThanOrEqual(0);
    expect(newerIdx).toBeLessThan(olderIdx);
  });

  it("respects limit and offset for pagination", async () => {
    const marker = `page${Date.now()}`;
    for (let i = 0; i < 3; i++) {
      await publishFixture(poster.userId, { title: `${marker} ${i}` });
    }

    const page1 = await admin.rpc("search_prompts", { p_query: marker, p_limit: 2, p_offset: 0 });
    const page2 = await admin.rpc("search_prompts", { p_query: marker, p_limit: 2, p_offset: 2 });

    expect(page1.data?.length).toBe(2);
    expect(page2.data?.length).toBe(1);
    const ids1 = page1.data?.map((d) => d.id) ?? [];
    const ids2 = page2.data?.map((d) => d.id) ?? [];
    expect(ids1.some((id) => ids2.includes(id))).toBe(false);
  });

  it("returns an empty array, not an error, for a query that matches nothing", async () => {
    const { data, error } = await admin.rpc("search_prompts", {
      p_query: "zzznonexistentmarker9999",
    });
    expect(error).toBeNull();
    expect(data).toEqual([]);
  });
});
