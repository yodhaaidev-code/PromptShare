import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { BulkComposer } from "./bulk-composer";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
}));

// Real 60s wait compressed to near-instant, so the 429-retry test doesn't
// need to fight fake-timer/microtask interleaving to skip a real delay.
vi.mock("@/lib/bulk-upload-config", () => ({ RATE_LIMIT_WAIT_MS: 5 }));

afterEach(cleanup);

function makeFile(name: string, content: string) {
  return new File([content], name, { type: "text/markdown" });
}

const SEED_A = [
  "# Prompt A",
  "",
  "**Target tool:** Claude",
  "",
  "```",
  "Body of prompt A.",
  "```",
].join("\n");

const SEED_B = ["# Prompt B", "", "**Target tool:** ChatGPT", "", "```", "Body of prompt B.", "```"].join(
  "\n",
);

describe("BulkComposer", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parses each selected file into an editable, previewed entry", async () => {
    render(<BulkComposer />);
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;

    await fireEvent.change(fileInput, {
      target: { files: [makeFile("a.md", SEED_A), makeFile("b.md", SEED_B)] },
    });

    await waitFor(() => {
      expect(screen.getByDisplayValue("Prompt A")).toBeInTheDocument();
      expect(screen.getByDisplayValue("Prompt B")).toBeInTheDocument();
    });
  });

  it("publishes each pending entry sequentially via analyze then create", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/prompts/analyze") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({ safe: true, suggestedLabels: ["x"], approvalToken: "tok", approvalExpiresAt: 1 }),
        });
      }
      if (url === "/api/prompts") {
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () => Promise.resolve({ prompt: { id: "new-id" } }),
        });
      }
      throw new Error("unexpected url " + url);
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<BulkComposer />);
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await fireEvent.change(fileInput, { target: { files: [makeFile("a.md", SEED_A)] } });
    await waitFor(() => expect(screen.getByDisplayValue("Prompt A")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /publish all/i }));

    await waitFor(() => expect(screen.getByText("1 / 1 published")).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledWith("/api/prompts/analyze", expect.anything());
    expect(fetchMock).toHaveBeenCalledWith("/api/prompts", expect.anything());
    expect(refresh).toHaveBeenCalled();
  });

  it("marks an entry rejected with the reason when the safety check fails, without publishing it", async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ safe: false, reason: "Contains disallowed content." }),
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<BulkComposer />);
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await fireEvent.change(fileInput, { target: { files: [makeFile("a.md", SEED_A)] } });
    await waitFor(() => expect(screen.getByDisplayValue("Prompt A")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /publish all/i }));

    await waitFor(() => expect(screen.getByText("Contains disallowed content.")).toBeInTheDocument());
    expect(fetchMock).toHaveBeenCalledTimes(1); // never reached the publish call
  });

  it("waits and retries on a 429 rate-limit response instead of failing", async () => {
    let analyzeCalls = 0;
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url === "/api/prompts/analyze") {
        analyzeCalls += 1;
        if (analyzeCalls === 1) {
          return Promise.resolve({ ok: false, status: 429, json: () => Promise.resolve({}) });
        }
        return Promise.resolve({
          ok: true,
          status: 200,
          json: () =>
            Promise.resolve({ safe: true, suggestedLabels: [], approvalToken: "tok", approvalExpiresAt: 1 }),
        });
      }
      return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ prompt: { id: "x" } }) });
    });
    vi.stubGlobal("fetch", fetchMock);

    render(<BulkComposer />);
    const fileInput = document.querySelector('input[type="file"]') as HTMLInputElement;
    await fireEvent.change(fileInput, { target: { files: [makeFile("a.md", SEED_A)] } });
    await waitFor(() => expect(screen.getByDisplayValue("Prompt A")).toBeInTheDocument());

    fireEvent.click(screen.getByRole("button", { name: /publish all/i }));

    await waitFor(() => expect(screen.getByText("waiting (rate limit)…")).toBeInTheDocument());
    expect(analyzeCalls).toBe(1);

    await waitFor(() => expect(screen.getByText("1 / 1 published")).toBeInTheDocument());
    expect(analyzeCalls).toBe(2);
  });
});
