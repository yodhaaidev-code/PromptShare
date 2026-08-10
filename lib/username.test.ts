import { describe, expect, it } from "vitest";
import { normalizeUsername, usernameFormatError } from "./username";

describe("normalizeUsername", () => {
  it("lowercases and trims", () => {
    expect(normalizeUsername("  PromptGuy_23  ")).toBe("promptguy_23");
  });
});

describe("usernameFormatError", () => {
  it("accepts a valid username", () => {
    expect(usernameFormatError("promptguy_23")).toBeNull();
  });

  it("rejects too short", () => {
    expect(usernameFormatError("ab")).not.toBeNull();
  });

  it("rejects too long", () => {
    expect(usernameFormatError("a".repeat(21))).not.toBeNull();
  });

  it("rejects uppercase (format check operates on already-normalized input)", () => {
    expect(usernameFormatError("PromptGuy")).not.toBeNull();
  });

  it("rejects disallowed characters", () => {
    expect(usernameFormatError("prompt-guy")).not.toBeNull();
    expect(usernameFormatError("prompt guy")).not.toBeNull();
    expect(usernameFormatError("prompt.guy")).not.toBeNull();
  });

  it("accepts underscores and digits", () => {
    expect(usernameFormatError("user_123")).toBeNull();
  });

  it.each(["admin", "api", "support", "promptshare", "root"])(
    "rejects reserved word: %s",
    (reserved) => {
      expect(usernameFormatError(reserved)).not.toBeNull();
    },
  );
});
