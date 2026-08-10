import { describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { DownloadButton, slugify } from "./download-button";

const rpc = vi.fn().mockResolvedValue({ data: null, error: null });
vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({ rpc }),
}));

const PROMPT = {
  id: "prompt-1",
  title: "Cold Outreach Email!",
  body: "Write a cold email.",
  targetTool: "claude" as const,
  sourceFormat: "raw" as const,
  labels: ["cold-outreach"],
};

describe("slugify", () => {
  it("lowercases and replaces non-alphanumeric runs with a single hyphen", () => {
    expect(slugify("Cold Outreach Email!")).toBe("cold-outreach-email");
  });

  it("trims leading/trailing hyphens", () => {
    expect(slugify("--Weird Title--")).toBe("weird-title");
  });

  it("falls back to 'prompt' for a title with no alphanumeric characters", () => {
    expect(slugify("!!!")).toBe("prompt");
  });
});

describe("DownloadButton", () => {
  it("calls increment_download_count with the prompt id when clicked", async () => {
    // jsdom doesn't implement anchor.click()'s navigation, but the element
    // methods used here (createObjectURL, click, revokeObjectURL) need stubs.
    global.URL.createObjectURL = vi.fn(() => "blob:mock");
    global.URL.revokeObjectURL = vi.fn();

    render(<DownloadButton prompt={PROMPT} />);
    fireEvent.click(screen.getByText("Download JSON"));

    await waitFor(() =>
      expect(rpc).toHaveBeenCalledWith("increment_download_count", { p_prompt_id: "prompt-1" }),
    );
  });

  it("does not block the download if the count increment fails", async () => {
    rpc.mockResolvedValueOnce({ data: null, error: { message: "boom" } });
    global.URL.createObjectURL = vi.fn(() => "blob:mock");
    global.URL.revokeObjectURL = vi.fn();

    render(<DownloadButton prompt={PROMPT} />);
    fireEvent.click(screen.getByText("Download JSON"));

    await waitFor(() => expect(global.URL.createObjectURL).toHaveBeenCalled());
  });
});
