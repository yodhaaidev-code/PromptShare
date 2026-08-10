import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { handleAnalyze } from "@/lib/handlers/analyze-handler";
import { handleCreatePrompt, handleEditPrompt } from "@/lib/handlers/prompts-write-handler";
import type { AnthropicMessagesClient } from "@/lib/anthropic";
import {
  adminClient,
  createTestUser,
  createTestProfile,
  deleteTestUser,
  type TestUser,
} from "./helpers";

function fakeAnthropicSafe(labels: string[] = ["cold-outreach", "sales"]): AnthropicMessagesClient {
  return {
    messages: {
      create: vi.fn().mockResolvedValue({
        content: [
          {
            type: "tool_use",
            id: "toolu_1",
            name: "submit_analysis",
            input: { safe: true, suggested_labels: labels },
          },
        ],
      }),
    },
  };
}

function fakeAnthropicUnsafe(category = "vulgar", reason = "Gratuitous profanity."): AnthropicMessagesClient {
  return {
    messages: {
      create: vi.fn().mockResolvedValue({
        content: [
          {
            type: "tool_use",
            id: "toolu_1",
            name: "submit_analysis",
            input: { safe: false, category, reason },
          },
        ],
      }),
    },
  };
}

function fakeAnthropicThrows(): AnthropicMessagesClient {
  return {
    messages: { create: vi.fn().mockRejectedValue(new Error("network down")) },
  };
}

const admin = adminClient();

describe("posting flow (analyze -> write), against real Postgres", () => {
  let user: TestUser;

  beforeAll(async () => {
    user = await createTestUser("posting-flow");
    await createTestProfile(user.userId);
  });

  afterAll(async () => {
    await deleteTestUser(user.userId);
  });

  it("happy path: safe verdict -> approval token -> prompt created with tags", async () => {
    const analyzeResult = await handleAnalyze({
      userId: user.userId,
      admin,
      payload: {
        title: "Cold outreach email",
        body: "Write a short, blunt cold email for a B2B SaaS product.",
        targetTool: "claude",
        sourceFormat: "raw",
      },
      anthropicClient: fakeAnthropicSafe(["cold-outreach", "sales"]),
    });
    expect(analyzeResult.status).toBe(200);
    expect(analyzeResult.body.safe).toBe(true);
    const { approvalToken, approvalExpiresAt, suggestedLabels } = analyzeResult.body as {
      approvalToken: string;
      approvalExpiresAt: number;
      suggestedLabels: string[];
    };

    const writeResult = await handleCreatePrompt({
      userId: user.userId,
      admin,
      payload: {
        title: "Cold outreach email",
        body: "Write a short, blunt cold email for a B2B SaaS product.",
        targetTool: "claude",
        sourceFormat: "raw",
        suggestedLabels,
        chosenLabels: ["cold-outreach"],
        approvalToken,
        approvalExpiresAt,
      },
    });

    expect(writeResult.status).toBe(201);
    const prompt = (writeResult.body as { prompt: { id: string } }).prompt;
    expect(prompt.id).toBeDefined();

    const { data: tags } = await admin
      .from("prompt_tags")
      .select("tags(label)")
      .eq("prompt_id", prompt.id);
    const labels = tags?.map((t) => (t.tags as unknown as { label: string }).label);
    expect(labels).toEqual(["cold-outreach"]);
  });

  it("content rejection: unsafe verdict logs to moderation_log and creates no prompt", async () => {
    const analyzeResult = await handleAnalyze({
      userId: user.userId,
      admin,
      payload: {
        title: "Bad prompt",
        body: "Some content that trips the safety check.",
        targetTool: "claude",
        sourceFormat: "raw",
      },
      anthropicClient: fakeAnthropicUnsafe("vulgar", "Gratuitous profanity is the point."),
    });

    expect(analyzeResult.status).toBe(422);
    expect(analyzeResult.body.safe).toBe(false);
    expect(analyzeResult.body).not.toHaveProperty("approvalToken");

    const { data: logs } = await admin
      .from("moderation_log")
      .select("*")
      .eq("user_id", user.userId)
      .eq("category", "vulgar");
    expect(logs?.length).toBeGreaterThan(0);
  });

  it("fails closed: an Anthropic error becomes a logged rejection, not a pass", async () => {
    const analyzeResult = await handleAnalyze({
      userId: user.userId,
      admin,
      payload: {
        title: "Whatever",
        body: "Content that never gets judged because the call itself fails.",
        targetTool: "claude",
        sourceFormat: "raw",
      },
      anthropicClient: fakeAnthropicThrows(),
    });

    expect(analyzeResult.status).toBe(503);
    expect(analyzeResult.body.verdict).toBe("rejected_check_error");

    const { data: logs } = await admin
      .from("moderation_log")
      .select("*")
      .eq("user_id", user.userId)
      .eq("category", "check_error");
    expect(logs?.length).toBeGreaterThan(0);
  });

  it("blocklist short-circuits before ever calling Anthropic", async () => {
    const anthropic = fakeAnthropicSafe();
    const analyzeResult = await handleAnalyze({
      userId: user.userId,
      admin,
      payload: {
        title: "x",
        body: "contains blocklist-mechanism-self-test-term-one in it",
        targetTool: "claude",
        sourceFormat: "raw",
      },
      anthropicClient: anthropic,
    });

    expect(analyzeResult.status).toBe(422);
    expect(anthropic.messages.create).not.toHaveBeenCalled();
  });

  it("rate limits after 5 analyze calls in the same window", async () => {
    const rl = await createTestUser("posting-flow-ratelimit");
    await createTestProfile(rl.userId);

    for (let i = 0; i < 5; i++) {
      const result = await handleAnalyze({
        userId: rl.userId,
        admin,
        payload: {
          title: `Attempt ${i}`,
          body: "Body text.",
          targetTool: "claude",
          sourceFormat: "raw",
        },
        anthropicClient: fakeAnthropicSafe(),
      });
      expect(result.status).not.toBe(429);
    }

    const sixth = await handleAnalyze({
      userId: rl.userId,
      admin,
      payload: {
        title: "Attempt 6",
        body: "Body text.",
        targetTool: "claude",
        sourceFormat: "raw",
      },
      anthropicClient: fakeAnthropicSafe(),
    });
    expect(sixth.status).toBe(429);

    await deleteTestUser(rl.userId);
  });

  describe("the write route cannot be bypassed", () => {
    it("rejects a create call with no approval token at all", async () => {
      const result = await handleCreatePrompt({
        userId: user.userId,
        admin,
        payload: {
          title: "Never approved",
          body: "Skipped /analyze entirely.",
          targetTool: "claude",
          sourceFormat: "raw",
          suggestedLabels: [],
          chosenLabels: [],
        },
      });
      expect(result.status).toBe(400);
    });

    it("rejects a create call with a fabricated token", async () => {
      const result = await handleCreatePrompt({
        userId: user.userId,
        admin,
        payload: {
          title: "Never approved",
          body: "Fabricated token.",
          targetTool: "claude",
          sourceFormat: "raw",
          suggestedLabels: [],
          chosenLabels: [],
          approvalToken: "0".repeat(64),
          approvalExpiresAt: Date.now() + 60_000,
        },
      });
      expect(result.status).toBe(403);
    });

    it("rejects a create call where the body was changed after approval", async () => {
      const analyzeResult = await handleAnalyze({
        userId: user.userId,
        admin,
        payload: {
          title: "Approved title",
          body: "Approved body.",
          targetTool: "claude",
          sourceFormat: "raw",
        },
        anthropicClient: fakeAnthropicSafe(),
      });
      const { approvalToken, approvalExpiresAt, suggestedLabels } = analyzeResult.body as {
        approvalToken: string;
        approvalExpiresAt: number;
        suggestedLabels: string[];
      };

      const result = await handleCreatePrompt({
        userId: user.userId,
        admin,
        payload: {
          title: "Approved title",
          body: "A completely different body that was never checked.",
          targetTool: "claude",
          sourceFormat: "raw",
          suggestedLabels,
          chosenLabels: [],
          approvalToken,
          approvalExpiresAt,
        },
      });
      expect(result.status).toBe(403);
    });

    it("rejects chosen labels that weren't in the suggested set", async () => {
      const analyzeResult = await handleAnalyze({
        userId: user.userId,
        admin,
        payload: {
          title: "Label injection attempt",
          body: "Body text for the label injection test.",
          targetTool: "claude",
          sourceFormat: "raw",
        },
        anthropicClient: fakeAnthropicSafe(["real-suggestion"]),
      });
      const { approvalToken, approvalExpiresAt, suggestedLabels } = analyzeResult.body as {
        approvalToken: string;
        approvalExpiresAt: number;
        suggestedLabels: string[];
      };

      const result = await handleCreatePrompt({
        userId: user.userId,
        admin,
        payload: {
          title: "Label injection attempt",
          body: "Body text for the label injection test.",
          targetTool: "claude",
          sourceFormat: "raw",
          suggestedLabels,
          chosenLabels: ["a-label-that-was-never-suggested"],
          approvalToken,
          approvalExpiresAt,
        },
      });
      expect(result.status).toBe(400);
    });

    it("rejects a token issued to a different user", async () => {
      const attacker = await createTestUser("posting-flow-attacker");
      await createTestProfile(attacker.userId);

      // Attacker gets their own legitimately-approved token...
      const analyzeResult = await handleAnalyze({
        userId: attacker.userId,
        admin,
        payload: {
          title: "Attacker's own approved content",
          body: "This part is legitimately theirs.",
          targetTool: "claude",
          sourceFormat: "raw",
        },
        anthropicClient: fakeAnthropicSafe(),
      });
      const { approvalToken, approvalExpiresAt, suggestedLabels } = analyzeResult.body as {
        approvalToken: string;
        approvalExpiresAt: number;
        suggestedLabels: string[];
      };

      // ...then tries to use it to publish as `user` instead.
      const result = await handleCreatePrompt({
        userId: user.userId,
        admin,
        payload: {
          title: "Attacker's own approved content",
          body: "This part is legitimately theirs.",
          targetTool: "claude",
          sourceFormat: "raw",
          suggestedLabels,
          chosenLabels: [],
          approvalToken,
          approvalExpiresAt,
        },
      });
      expect(result.status).toBe(403);

      await deleteTestUser(attacker.userId);
    });
  });

  describe("edit", () => {
    it("lets the owner edit their own prompt", async () => {
      // Dedicated user — the rate limiter (5 analyze calls/minute) is
      // shared with every other test above that also used `user.userId`;
      // reusing it here would fail this test for the rate limiter working
      // correctly, not for any bug in the edit flow itself.
      const editor = await createTestUser("posting-flow-editor");
      await createTestProfile(editor.userId);
      const created = await publishPrompt(editor.userId, "Original title", "Original body.");

      const analyzeResult = await handleAnalyze({
        userId: editor.userId,
        admin,
        payload: {
          title: "Edited title",
          body: "Edited body.",
          targetTool: "claude",
          sourceFormat: "raw",
        },
        anthropicClient: fakeAnthropicSafe(["edited-label"]),
      });
      const { approvalToken, approvalExpiresAt, suggestedLabels } = analyzeResult.body as {
        approvalToken: string;
        approvalExpiresAt: number;
        suggestedLabels: string[];
      };

      const editResult = await handleEditPrompt({
        userId: editor.userId,
        admin,
        promptId: created.id,
        payload: {
          title: "Edited title",
          body: "Edited body.",
          targetTool: "claude",
          sourceFormat: "raw",
          suggestedLabels,
          chosenLabels: ["edited-label"],
          approvalToken,
          approvalExpiresAt,
        },
      });

      expect(editResult.status).toBe(200);
      const { data: reloaded } = await admin
        .from("prompts")
        .select("title, body")
        .eq("id", created.id)
        .single();
      expect(reloaded?.title).toBe("Edited title");
      await deleteTestUser(editor.userId);
    });

    it("blocks a non-owner from editing", async () => {
      // Dedicated owner, same rate-limit-isolation reasoning as above.
      const owner = await createTestUser("posting-flow-edit-owner");
      await createTestProfile(owner.userId);
      const created = await publishPrompt(owner.userId, "Owner's title", "Owner's body.");
      const other = await createTestUser("posting-flow-non-owner");
      await createTestProfile(other.userId);

      const analyzeResult = await handleAnalyze({
        userId: other.userId,
        admin,
        payload: {
          title: "Hijacked title",
          body: "Hijacked body.",
          targetTool: "claude",
          sourceFormat: "raw",
        },
        anthropicClient: fakeAnthropicSafe(),
      });
      const { approvalToken, approvalExpiresAt, suggestedLabels } = analyzeResult.body as {
        approvalToken: string;
        approvalExpiresAt: number;
        suggestedLabels: string[];
      };

      const editResult = await handleEditPrompt({
        userId: other.userId,
        admin,
        promptId: created.id,
        payload: {
          title: "Hijacked title",
          body: "Hijacked body.",
          targetTool: "claude",
          sourceFormat: "raw",
          suggestedLabels,
          chosenLabels: [],
          approvalToken,
          approvalExpiresAt,
        },
      });

      expect(editResult.status).toBe(403);
      const { data: reloaded } = await admin
        .from("prompts")
        .select("title")
        .eq("id", created.id)
        .single();
      expect(reloaded?.title).toBe("Owner's title");

      await deleteTestUser(other.userId);
      await deleteTestUser(owner.userId);
    });
  });
});

async function publishPrompt(userId: string, title: string, body: string) {
  const analyzeResult = await handleAnalyze({
    userId,
    admin,
    payload: { title, body, targetTool: "claude", sourceFormat: "raw" },
    anthropicClient: fakeAnthropicSafe(),
  });
  const { approvalToken, approvalExpiresAt, suggestedLabels } = analyzeResult.body as {
    approvalToken: string;
    approvalExpiresAt: number;
    suggestedLabels: string[];
  };
  const writeResult = await handleCreatePrompt({
    userId,
    admin,
    payload: {
      title,
      body,
      targetTool: "claude",
      sourceFormat: "raw",
      suggestedLabels,
      chosenLabels: [],
      approvalToken,
      approvalExpiresAt,
    },
  });
  return (writeResult.body as { prompt: { id: string } }).prompt;
}
