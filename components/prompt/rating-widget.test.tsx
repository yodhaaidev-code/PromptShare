import { beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { RatingWidget } from "./rating-widget";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh }),
  usePathname: () => "/p/p1",
}));

const getClaims = vi.fn().mockResolvedValue({ data: { claims: { sub: "viewer-1" } } });
const insert = vi.fn().mockResolvedValue({ error: null });
const update = vi.fn().mockReturnValue({
  eq: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
});

vi.mock("@/lib/supabase/client", () => ({
  createClient: () => ({
    auth: { getClaims },
    from: () => ({ insert, update }),
  }),
}));

describe("RatingWidget", () => {
  beforeEach(() => {
    // clearAllMocks (not resetAllMocks) — keeps the .mockResolvedValue /
    // .mockReturnValue setups above, only clears call history between tests.
    vi.clearAllMocks();
    getClaims.mockResolvedValue({ data: { claims: { sub: "viewer-1" } } });
    insert.mockResolvedValue({ error: null });
    update.mockReturnValue({
      eq: vi.fn().mockReturnValue({ eq: vi.fn().mockResolvedValue({ error: null }) }),
    });
  });

  it("shows a disabled message for the owner, not a rating control", () => {
    render(<RatingWidget promptId="p1" isLoggedIn isOwner initialValue={null} />);
    expect(screen.getByText(/can't rate your own prompt/i)).toBeInTheDocument();
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("shows a sign-in prompt when logged out, linking back to the current page", () => {
    render(<RatingWidget promptId="p1" isLoggedIn={false} isOwner={false} initialValue={null} />);
    const link = screen.getByText("Sign in to rate");
    expect(link).toBeInTheDocument();
    expect(link).toHaveAttribute("href", `/?next=${encodeURIComponent("/p/p1")}`);
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
  });

  it("shows an interactive 5-star control for an eligible logged-in viewer", () => {
    render(<RatingWidget promptId="p1" isLoggedIn isOwner={false} initialValue={null} />);
    expect(screen.getByRole("radiogroup")).toBeInTheDocument();
    expect(screen.getAllByRole("radio")).toHaveLength(5);
  });

  it("inserts a new rating on first submit", async () => {
    render(<RatingWidget promptId="p1" isLoggedIn isOwner={false} initialValue={null} />);
    fireEvent.click(screen.getByLabelText("4 stars"));

    await waitFor(() =>
      expect(insert).toHaveBeenCalledWith({ prompt_id: "p1", user_id: "viewer-1", value: 4 }),
    );
    expect(update).not.toHaveBeenCalled();
  });

  it("updates the existing rating on a second submit, not a second insert", async () => {
    render(<RatingWidget promptId="p1" isLoggedIn isOwner={false} initialValue={3} />);
    fireEvent.click(screen.getByLabelText("5 stars"));

    await waitFor(() => expect(update).toHaveBeenCalledWith({ value: 5 }));
    expect(insert).not.toHaveBeenCalled();
  });

  it("refreshes the page's server-fetched data after a successful rating", async () => {
    render(<RatingWidget promptId="p1" isLoggedIn isOwner={false} initialValue={null} />);
    fireEvent.click(screen.getByLabelText("2 stars"));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
  });
});
