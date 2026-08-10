import { describe, expect, it, vi } from "vitest";
import { analyzePrompt, parseAnalysisToolInput, type AnthropicMessagesClient } from "./anthropic";

describe("parseAnalysisToolInput", () => {
  it("accepts a valid safe result", () => {
    const result = parseAnalysisToolInput({
      safe: true,
      suggested_labels: ["cold-outreach", "sales"],
    });
    expect(result).toEqual({
      safe: true,
      suggestedLabels: ["cold-outreach", "sales"],
    });
  });

  it("accepts a valid unsafe result", () => {
    const result = parseAnalysisToolInput({
      safe: false,
      category: "vulgar",
      reason: "Gratuitous profanity is the point of this prompt.",
    });
    expect(result).toEqual({
      safe: false,
      category: "vulgar",
      reason: "Gratuitous profanity is the point of this prompt.",
      suggestedLabels: [],
    });
  });

  it("throws when safe is missing", () => {
    expect(() => parseAnalysisToolInput({ suggested_labels: [] })).toThrow();
  });

  it("throws when safe:true has no suggested_labels array", () => {
    expect(() => parseAnalysisToolInput({ safe: true })).toThrow();
  });

  it("throws when safe:true has a non-array suggested_labels", () => {
    expect(() => parseAnalysisToolInput({ safe: true, suggested_labels: "not-an-array" })).toThrow();
  });

  it("throws when safe:true has a non-string item in suggested_labels", () => {
    expect(() =>
      parseAnalysisToolInput({ safe: true, suggested_labels: ["ok", 123] }),
    ).toThrow();
  });

  it("throws when safe:false has an invalid category", () => {
    expect(() =>
      parseAnalysisToolInput({ safe: false, category: "not_a_real_category", reason: "x" }),
    ).toThrow();
  });

  it("throws when safe:false has no category at all", () => {
    expect(() => parseAnalysisToolInput({ safe: false, reason: "x" })).toThrow();
  });

  it("throws when safe:false has an empty reason", () => {
    expect(() =>
      parseAnalysisToolInput({ safe: false, category: "vulgar", reason: "   " }),
    ).toThrow();
  });

  it("throws when safe:false has no reason at all", () => {
    expect(() => parseAnalysisToolInput({ safe: false, category: "vulgar" })).toThrow();
  });

  it("rejects check_error as a model-assignable category — that one is reserved for our own fail-closed path", () => {
    expect(() =>
      parseAnalysisToolInput({ safe: false, category: "check_error", reason: "x" }),
    ).toThrow();
  });

  it("throws on a non-object input", () => {
    expect(() => parseAnalysisToolInput(null)).toThrow();
    expect(() => parseAnalysisToolInput("a string")).toThrow();
    expect(() => parseAnalysisToolInput(42)).toThrow();
  });
});

describe("analyzePrompt", () => {
  const input = { title: "Test", body: "Test body", targetTool: "claude" as const };

  it("extracts and validates the tool_use block from a well-formed response", async () => {
    const fakeClient: AnthropicMessagesClient = {
      messages: {
        create: vi.fn().mockResolvedValue({
          content: [
            {
              type: "tool_use",
              id: "toolu_1",
              name: "submit_analysis",
              input: { safe: true, suggested_labels: ["a", "b"] },
            },
          ],
        }),
      },
    };

    const result = await analyzePrompt(input, fakeClient);
    expect(result.safe).toBe(true);
    expect(result.suggestedLabels).toEqual(["a", "b"]);
  });

  it("throws if the response has no tool_use block", async () => {
    const fakeClient: AnthropicMessagesClient = {
      messages: {
        create: vi.fn().mockResolvedValue({
          content: [{ type: "text", text: "I refuse to use the tool." }],
        }),
      },
    };

    await expect(analyzePrompt(input, fakeClient)).rejects.toThrow();
  });

  it("propagates a network/SDK error instead of swallowing it", async () => {
    const fakeClient: AnthropicMessagesClient = {
      messages: {
        create: vi.fn().mockRejectedValue(new Error("network down")),
      },
    };

    await expect(analyzePrompt(input, fakeClient)).rejects.toThrow("network down");
  });

  it("throws if the tool_use input is malformed, rather than returning a fabricated result", async () => {
    const fakeClient: AnthropicMessagesClient = {
      messages: {
        create: vi.fn().mockResolvedValue({
          content: [
            { type: "tool_use", id: "toolu_1", name: "submit_analysis", input: { safe: "yes" } },
          ],
        }),
      },
    };

    await expect(analyzePrompt(input, fakeClient)).rejects.toThrow();
  });
});
