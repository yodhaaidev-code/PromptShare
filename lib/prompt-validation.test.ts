import { describe, expect, it } from "vitest";
import { validatePromptFields, MAX_TITLE_LENGTH } from "./prompt-validation";

const VALID = {
  title: "A title",
  body: "A body",
  targetTool: "claude",
  sourceFormat: "raw",
};

describe("validatePromptFields", () => {
  it("accepts a fully valid input", () => {
    expect(validatePromptFields(VALID)).toBeNull();
  });

  it("rejects missing title", () => {
    expect(validatePromptFields({ ...VALID, title: undefined })).not.toBeNull();
  });

  it("rejects a whitespace-only title", () => {
    expect(validatePromptFields({ ...VALID, title: "   " })).not.toBeNull();
  });

  it("rejects a title over the max length", () => {
    expect(
      validatePromptFields({ ...VALID, title: "a".repeat(MAX_TITLE_LENGTH + 1) }),
    ).not.toBeNull();
  });

  it("accepts a title at exactly the max length", () => {
    expect(validatePromptFields({ ...VALID, title: "a".repeat(MAX_TITLE_LENGTH) })).toBeNull();
  });

  it("rejects a non-string body", () => {
    expect(validatePromptFields({ ...VALID, body: 12345 })).not.toBeNull();
  });

  it("rejects an empty body", () => {
    expect(validatePromptFields({ ...VALID, body: "" })).not.toBeNull();
  });

  it("rejects an invalid target tool", () => {
    expect(validatePromptFields({ ...VALID, targetTool: "copilot" })).not.toBeNull();
  });

  it("rejects an invalid source format", () => {
    expect(validatePromptFields({ ...VALID, sourceFormat: "pdf" })).not.toBeNull();
  });

  describe("json source format", () => {
    it("accepts valid JSON content", () => {
      expect(
        validatePromptFields({ ...VALID, sourceFormat: "json", body: '{"a": 1}' }),
      ).toBeNull();
    });

    it("rejects content labeled json that isn't parseable", () => {
      expect(
        validatePromptFields({ ...VALID, sourceFormat: "json", body: "{not valid json" }),
      ).not.toBeNull();
    });

    it("does not apply the JSON check to other formats", () => {
      // "{not valid json" is not valid JSON, but as raw/md/txt that's fine —
      // it's just prompt text that happens to start with a brace.
      expect(
        validatePromptFields({ ...VALID, sourceFormat: "raw", body: "{not valid json" }),
      ).toBeNull();
    });
  });
});
