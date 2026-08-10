import { describe, expect, it } from "vitest";
import { blocklistMatch, bodyLengthError, MAX_PROMPT_BODY_LENGTH } from "./moderation";

describe("blocklistMatch", () => {
  it("matches a listed term at a word boundary", () => {
    const result = blocklistMatch("this text contains blocklist-mechanism-self-test-term-one here");
    expect(result.matched).toBe(true);
    expect(result.term).toBe("blocklist-mechanism-self-test-term-one");
  });

  it("is case-insensitive", () => {
    expect(blocklistMatch("BLOCKLIST-MECHANISM-SELF-TEST-TERM-ONE").matched).toBe(true);
  });

  it("does not match inside an unrelated longer word", () => {
    // word-boundary matching should not fire on a substring occurrence
    expect(blocklistMatch("blocklist-mechanism-self-test-term-oneish").matched).toBe(false);
  });

  it("does not match ordinary safe text", () => {
    expect(blocklistMatch("Write a cold outreach email for a B2B SaaS product.").matched).toBe(
      false,
    );
  });
});

describe("bodyLengthError", () => {
  it("rejects empty body", () => {
    expect(bodyLengthError("")).not.toBeNull();
  });

  it("accepts a normal-length body", () => {
    expect(bodyLengthError("A reasonably sized prompt body.")).toBeNull();
  });

  it("accepts exactly the max length", () => {
    expect(bodyLengthError("a".repeat(MAX_PROMPT_BODY_LENGTH))).toBeNull();
  });

  it("rejects one character over the max", () => {
    expect(bodyLengthError("a".repeat(MAX_PROMPT_BODY_LENGTH + 1))).not.toBeNull();
  });
});
