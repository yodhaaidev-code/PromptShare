import { describe, expect, it, vi, beforeEach } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { SearchForm } from "./search-form";

const push = vi.fn();
let params = new URLSearchParams();

vi.mock("next/navigation", () => ({
  useRouter: () => ({ push }),
  usePathname: () => "/search",
  useSearchParams: () => params,
}));

describe("SearchForm", () => {
  beforeEach(() => {
    push.mockClear();
    params = new URLSearchParams();
  });

  it("debounces text input before updating the URL", async () => {
    render(<SearchForm />);
    fireEvent.change(screen.getByPlaceholderText(/search prompts/i), {
      target: { value: "cold email" },
    });

    expect(push).not.toHaveBeenCalled();

    await waitFor(() => expect(push).toHaveBeenCalledWith("/search?q=cold+email"), {
      timeout: 1000,
    });
  });

  it("removes the q param entirely when cleared, rather than leaving q=", async () => {
    params = new URLSearchParams("q=something");
    render(<SearchForm />);
    fireEvent.change(screen.getByPlaceholderText(/search prompts/i), {
      target: { value: "" },
    });

    await waitFor(() => expect(push).toHaveBeenCalledWith("/search?"), { timeout: 1000 });
  });

  it("updates the tool filter immediately, no debounce", () => {
    render(<SearchForm />);
    fireEvent.change(screen.getByDisplayValue("Any tool"), { target: { value: "claude" } });
    expect(push).toHaveBeenCalledWith("/search?tool=claude");
  });

  it("preserves existing params when changing sort", () => {
    params = new URLSearchParams("q=cold+email&tool=claude");
    render(<SearchForm />);
    fireEvent.change(screen.getByDisplayValue("Sort: Relevance"), {
      target: { value: "rating" },
    });
    const calledWith = push.mock.calls[0][0] as string;
    expect(calledWith).toContain("q=cold+email");
    expect(calledWith).toContain("tool=claude");
    expect(calledWith).toContain("sort=rating");
  });
});
