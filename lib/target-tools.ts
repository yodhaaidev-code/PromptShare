import type { TargetTool } from "@/types/database";

export const TARGET_TOOLS: { value: TargetTool; label: string }[] = [
  { value: "claude", label: "Claude" },
  { value: "chatgpt", label: "ChatGPT" },
  { value: "gemini", label: "Gemini" },
  { value: "midjourney", label: "Midjourney" },
  { value: "dalle", label: "DALL·E" },
  { value: "other", label: "Other" },
];
