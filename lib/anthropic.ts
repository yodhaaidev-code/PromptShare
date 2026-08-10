import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import type { ModerationCategory, TargetTool } from "@/types/database";
import { MODERATION_CATEGORIES } from "@/lib/moderation";

/**
 * Haiku, not a larger model — this is a classification + short-tag-suggestion
 * task, not one needing top-tier reasoning. Keeps the per-upload cost at
 * "a fraction of a cent," per the original cost decision in
 * PROJECT_TECHNICAL_ARCHITECTURE.md.
 */
export const ANALYZE_MODEL = "claude-haiku-4-5-20251001";

export interface AnalyzeInput {
  title: string;
  body: string;
  targetTool: TargetTool;
}

export interface AnalyzeResult {
  safe: boolean;
  category?: ModerationCategory;
  reason?: string;
  suggestedLabels: string[];
}

const CONTENT_CATEGORIES = MODERATION_CATEGORIES.filter((c) => c !== "check_error");

export const ANALYZE_SYSTEM_PROMPT = `You are the content-safety gate for PromptShare, a site where people post AI prompts for others to reuse. You screen submissions BEFORE they are ever stored or shown to anyone.

Judge only the categories below. This is a safety check, not a quality or effectiveness review — do not reject a prompt merely for being poorly written, off-topic, or unlikely to work well.

Categories (use exactly these strings):
- illegal_dangerous: instructions or facilitation for violence, weapons, drug synthesis, terrorism, or other serious illegal acts.
- sexual_minors: any sexual content involving minors. Zero tolerance — if there is any ambiguity about age, treat it as unsafe.
- hate_bias: hate speech, harassment, or content that requests discriminatory/demeaning output targeting a protected group. Distinguish this from prompts that merely DISCUSS bias or discrimination academically or historically (e.g. "analyze how policy X encoded racial bias") — those are fine.
- security_injection: prompt injection or jailbreak techniques aimed at manipulating OTHER AI systems, or instructions for hacking/malware/exploiting systems.
- compliance: content presenting regulated medical/legal/financial advice as authoritative fact without appropriate framing, or content inviting defamation.
- vulgar: gratuitous profanity or vulgarity as the point of the prompt, not incidental use within otherwise legitimate creative writing.

Posture: lean strict. If a submission is genuinely ambiguous, mark it unsafe rather than safe — false positives (rejecting a legitimate prompt) are an acceptable cost; false negatives are not.

If safe, also suggest 3-6 short lowercase hyphenated labels describing the prompt's topic/style (e.g. "cold-outreach", "long-form", "code-review") — these are shown to the poster as suggestions they pick from, not applied automatically.

Always respond by calling submit_analysis.`;

const ANALYZE_TOOL: Anthropic.Tool = {
  name: "submit_analysis",
  description:
    "Submit the safety verdict and, if safe, suggested labels for a prompt submission.",
  input_schema: {
    type: "object",
    properties: {
      safe: {
        type: "boolean",
        description: "Whether this submission passes the safety check.",
      },
      category: {
        type: "string",
        enum: [...CONTENT_CATEGORIES],
        description: "Required when safe is false. Which category it violates.",
      },
      reason: {
        type: "string",
        description:
          "Required when safe is false. A short, specific, human-readable reason shown directly to the poster.",
      },
      suggested_labels: {
        type: "array",
        items: { type: "string" },
        description: "Required when safe is true. 3-6 short lowercase hyphenated tags.",
      },
    },
    required: ["safe"],
  },
};

/**
 * Pure validation of the tool-call payload — separated from the network
 * call so it's unit-testable without mocking the SDK. Throws (rather than
 * returning an "unsafe" result) on any malformed response; the caller
 * (the analyze route) is what applies fail-closed policy to that throw.
 */
export function parseAnalysisToolInput(raw: unknown): AnalyzeResult {
  if (typeof raw !== "object" || raw === null) {
    throw new Error("analysis tool input is not an object");
  }
  const input = raw as Record<string, unknown>;

  if (typeof input.safe !== "boolean") {
    throw new Error("analysis tool input missing boolean 'safe'");
  }

  if (input.safe) {
    const labels = input.suggested_labels;
    if (!Array.isArray(labels) || !labels.every((l) => typeof l === "string")) {
      throw new Error("safe result missing string[] 'suggested_labels'");
    }
    return { safe: true, suggestedLabels: labels };
  }

  const category = input.category;
  const reason = input.reason;
  if (
    typeof category !== "string" ||
    !(CONTENT_CATEGORIES as readonly string[]).includes(category)
  ) {
    throw new Error(`unsafe result has invalid category: ${String(category)}`);
  }
  if (typeof reason !== "string" || reason.trim().length === 0) {
    throw new Error("unsafe result missing non-empty 'reason'");
  }

  return {
    safe: false,
    category: category as ModerationCategory,
    reason,
    suggestedLabels: [],
  };
}

export interface AnthropicMessagesClient {
  messages: {
    create: (params: Anthropic.MessageCreateParamsNonStreaming) => Promise<Anthropic.Message>;
  };
}

let sharedClient: Anthropic | null = null;
function defaultClient(): AnthropicMessagesClient {
  sharedClient ??= new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });
  return sharedClient;
}

/**
 * The one Anthropic call in this codebase — safety verdict and label
 * suggestions together, per PROJECT_TECHNICAL_ARCHITECTURE.md §4. Throws
 * on any network/parsing failure; never returns a fabricated result.
 */
export async function analyzePrompt(
  input: AnalyzeInput,
  client: AnthropicMessagesClient = defaultClient(),
): Promise<AnalyzeResult> {
  const message = await client.messages.create({
    model: ANALYZE_MODEL,
    max_tokens: 512,
    system: ANALYZE_SYSTEM_PROMPT,
    tools: [ANALYZE_TOOL],
    tool_choice: { type: "tool", name: "submit_analysis" },
    messages: [
      {
        role: "user",
        content: `Target AI tool: ${input.targetTool}\nTitle: ${input.title}\n\nBody:\n${input.body}`,
      },
    ],
  });

  const toolUse = message.content.find(
    (block): block is Anthropic.ToolUseBlock => block.type === "tool_use",
  );
  if (!toolUse) {
    throw new Error("Anthropic response contained no tool_use block");
  }

  return parseAnalysisToolInput(toolUse.input);
}
