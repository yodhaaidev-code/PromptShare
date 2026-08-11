import { describe, expect, it } from "vitest";
import { parsePromptFile } from "./parse-prompt-file";

describe("parsePromptFile", () => {
  it("extracts title, target tool, and fenced body from the seed-prompt template", () => {
    const content = [
      "# Resume Bullet Point Rewriter",
      "",
      "**Target tool:** ChatGPT",
      "",
      "```",
      "## Role",
      "You are an expert resume writer.",
      "```",
      "",
    ].join("\n");

    const result = parsePromptFile("01-resume-bullet-point-rewriter.md", content);

    expect(result.title).toBe("Resume Bullet Point Rewriter");
    expect(result.targetTool).toBe("chatgpt");
    expect(result.body).toBe("## Role\nYou are an expert resume writer.");
    expect(result.sourceFormat).toBe("md");
  });

  it("maps every documented tool alias case-insensitively", () => {
    const make = (tool: string) =>
      parsePromptFile("x.md", `# T\n\n**Target tool:** ${tool}\n\n\`\`\`\nbody\n\`\`\``).targetTool;

    expect(make("Claude")).toBe("claude");
    expect(make("chatgpt")).toBe("chatgpt");
    expect(make("GPT")).toBe("chatgpt");
    expect(make("Gemini")).toBe("gemini");
    expect(make("Midjourney")).toBe("midjourney");
    expect(make("DALL·E")).toBe("dalle");
  });

  it("falls back to the filename and 'other' tool for a file with no header", () => {
    const result = parsePromptFile("my-notes.txt", "just some plain prompt text, no headers at all");

    expect(result.title).toBe("my-notes");
    expect(result.targetTool).toBe("other");
    expect(result.body).toBe("just some plain prompt text, no headers at all");
    expect(result.sourceFormat).toBe("txt");
  });

  it("derives sourceFormat from the file extension", () => {
    expect(parsePromptFile("a.json", '{"a":1}').sourceFormat).toBe("json");
    expect(parsePromptFile("a.md", "# hi").sourceFormat).toBe("md");
    expect(parsePromptFile("a.txt", "hi").sourceFormat).toBe("txt");
  });
});
