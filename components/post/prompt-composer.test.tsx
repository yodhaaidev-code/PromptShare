import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { PromptComposer } from "./prompt-composer";

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn() }),
}));

function jsonResponse(status: number, body: unknown) {
  return {
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  } as Response;
}

describe("PromptComposer", () => {
  beforeEach(() => {
    vi.stubGlobal("fetch", vi.fn());
  });
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function fillBasicForm() {
    fireEvent.change(screen.getByPlaceholderText("Paste your prompt here…"), {
      target: { value: "Write a cold outreach email." },
    });
    fireEvent.change(screen.getByPlaceholderText("Cold outreach email that gets replies"), {
      target: { value: "Cold outreach email" },
    });
  }

  it("disables submit until title and body are filled", () => {
    render(<PromptComposer />);
    expect(screen.getByText("Check & Publish")).toBeDisabled();
    fillBasicForm();
    expect(screen.getByText("Check & Publish")).not.toBeDisabled();
  });

  it("shows the label picker, pre-selecting all suggestions, on a safe verdict", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(200, {
        safe: true,
        suggestedLabels: ["cold-outreach", "sales"],
        approvalToken: "token123",
        approvalExpiresAt: Date.now() + 600_000,
      }),
    );

    render(<PromptComposer />);
    fillBasicForm();
    fireEvent.click(screen.getByText("Check & Publish"));

    await waitFor(() => expect(screen.getByText("Pick labels for this prompt")).toBeInTheDocument());
    const coldOutreachChip = screen.getByText("cold-outreach");
    const salesChip = screen.getByText("sales");
    // Pre-selected chips render with the "on" (accent) state.
    expect(coldOutreachChip.className).toContain("chip-on");
    expect(salesChip.className).toContain("chip-on");
  });

  it("shows the rejection reason and an Edit & resubmit path that preserves content", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(422, { safe: false, verdict: "rejected_content", reason: "Too vulgar." }),
    );

    render(<PromptComposer />);
    fillBasicForm();
    fireEvent.click(screen.getByText("Check & Publish"));

    await waitFor(() => expect(screen.getByText("Too vulgar.")).toBeInTheDocument());
    expect(screen.getByText("Edit & resubmit")).toBeInTheDocument();

    fireEvent.click(screen.getByText("Edit & resubmit"));

    // Back to editable state, content preserved, ready to resubmit.
    expect(screen.queryByText("Too vulgar.")).not.toBeInTheDocument();
    expect(screen.getByDisplayValue("Cold outreach email")).toBeInTheDocument();
    expect(screen.getByText("Check & Publish")).not.toBeDisabled();
  });

  it("shows a rate-limit specific message on 429", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(jsonResponse(429, { error: "Too many submissions." }));

    render(<PromptComposer />);
    fillBasicForm();
    fireEvent.click(screen.getByText("Check & Publish"));

    await waitFor(() =>
      expect(screen.getByText(/wait a minute and try again/i)).toBeInTheDocument(),
    );
  });

  it("toggling a label chip removes it from the chosen set before publish", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(200, {
        safe: true,
        suggestedLabels: ["cold-outreach", "sales"],
        approvalToken: "token123",
        approvalExpiresAt: Date.now() + 600_000,
      }),
    );
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(201, { prompt: { id: "new-prompt-id" } }),
    );

    render(<PromptComposer />);
    fillBasicForm();
    fireEvent.click(screen.getByText("Check & Publish"));
    await waitFor(() => screen.getByText("Pick labels for this prompt"));

    fireEvent.click(screen.getByText("sales")); // deselect
    fireEvent.click(screen.getByText("Publish"));

    await waitFor(() => expect(fetch).toHaveBeenCalledTimes(2));
    const secondCallBody = JSON.parse(vi.mocked(fetch).mock.calls[1][1]!.body as string);
    expect(secondCallBody.chosenLabels).toEqual(["cold-outreach"]);
    expect(secondCallBody.suggestedLabels).toEqual(["cold-outreach", "sales"]);
  });

  it("recovers from a network failure during the check step instead of getting stuck on 'Checking…'", async () => {
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));

    render(<PromptComposer />);
    fillBasicForm();
    fireEvent.click(screen.getByText("Check & Publish"));

    await waitFor(() =>
      expect(screen.getByText(/something went wrong/i)).toBeInTheDocument(),
    );
    // Recovered to a real, clickable state — not stuck disabled forever.
    expect(screen.getByText("Edit & resubmit")).not.toBeDisabled();
  });

  it("recovers from a network failure during the publish step instead of getting stuck on 'Publishing…'", async () => {
    vi.mocked(fetch).mockResolvedValueOnce(
      jsonResponse(200, {
        safe: true,
        suggestedLabels: [],
        approvalToken: "token123",
        approvalExpiresAt: Date.now() + 600_000,
      }),
    );
    vi.mocked(fetch).mockRejectedValueOnce(new TypeError("Failed to fetch"));

    render(<PromptComposer />);
    fillBasicForm();
    fireEvent.click(screen.getByText("Check & Publish"));
    await waitFor(() => screen.getByText("Pick labels for this prompt"));

    fireEvent.click(screen.getByText("Publish"));

    await waitFor(() => expect(screen.getByText(/something went wrong/i)).toBeInTheDocument());
    // Back to a real, clickable state — not stuck disabled forever.
    expect(screen.getByText("Publish")).not.toBeDisabled();
  });
});
