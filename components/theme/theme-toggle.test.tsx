import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { render, screen, fireEvent, waitFor } from "@testing-library/react";
import { ThemeToggle } from "./theme-toggle";
import { THEME_STORAGE_KEY } from "./theme-constants";

describe("ThemeToggle", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-theme");
    window.localStorage.clear();
  });
  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
    window.localStorage.clear();
  });

  it("shows light (pressed) by default when no data-theme is set", async () => {
    render(<ThemeToggle />);
    await waitFor(() => expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true"));
  });

  it("corrects to dark (unpressed) on mount if the init script already set data-theme=dark", async () => {
    document.documentElement.setAttribute("data-theme", "dark");
    render(<ThemeToggle />);
    await waitFor(() => expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "false"));
  });

  it("switching to dark sets the DOM attribute and persists to localStorage", async () => {
    render(<ThemeToggle />);
    await waitFor(() => expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true"));

    fireEvent.click(screen.getByRole("button"));

    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("dark");
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "false");
  });

  it("switching back to light removes the DOM attribute entirely, not just sets it to 'light'", async () => {
    document.documentElement.setAttribute("data-theme", "dark");
    render(<ThemeToggle />);
    await waitFor(() => expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "false"));

    fireEvent.click(screen.getByRole("button"));

    // No attribute at all -> :root's unqualified light tokens apply, same
    // as a user who never touched the toggle.
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
    expect(window.localStorage.getItem(THEME_STORAGE_KEY)).toBe("light");
    expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true");
  });

  it("does not crash if localStorage throws (private browsing, etc.)", async () => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = () => {
      throw new Error("blocked");
    };

    render(<ThemeToggle />);
    await waitFor(() => expect(screen.getByRole("button")).toHaveAttribute("aria-pressed", "true"));
    expect(() => fireEvent.click(screen.getByRole("button"))).not.toThrow();
    // The DOM/UI state still updates even though persistence silently failed.
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");

    Storage.prototype.setItem = original;
  });
});
