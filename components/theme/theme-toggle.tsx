"use client";

import { useEffect, useState } from "react";
import { THEME_STORAGE_KEY } from "./theme-constants";

/**
 * Manual, remembered opt-in — light stays the default in every fresh
 * browser (no prefers-color-scheme wiring). See theme-init-script.ts for
 * how the choice is applied before first paint, avoiding a flash of the
 * wrong theme.
 *
 * Top-right, badge-style container with a text label: an earlier
 * icon-only, low-opacity, bottom-right version was hard to notice and hard
 * to identify at a glance — this keeps the analog-switch visual (still the
 * right fit for the "robotic/old-school" look) but makes it read
 * unambiguously as a clickable control, the way the other `.badge`
 * elements on the site do.
 */
export function ThemeToggle() {
  // Assume light (the default for anyone without a stored preference) so
  // the button renders immediately instead of popping in after mount;
  // corrected below within the same frame if the init script set dark.
  const [theme, setTheme] = useState<"dark" | "light">("light");

  useEffect(() => {
    // queueMicrotask (not a direct call) keeps this in "callback reacting
    // to an external system" shape rather than "mirroring state directly
    // in the effect body" — same eslint react-hooks/set-state-in-effect
    // consideration as components/auth/username-form.tsx. Runs before the
    // next paint either way, so there's no visible flash.
    queueMicrotask(() => {
      const current =
        document.documentElement.getAttribute("data-theme") === "dark" ? "dark" : "light";
      setTheme(current);
    });
  }, []);

  function toggle() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    if (next === "dark") {
      document.documentElement.setAttribute("data-theme", "dark");
    } else {
      document.documentElement.removeAttribute("data-theme");
    }
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next);
    } catch {
      // Private browsing / storage disabled — theme just won't persist
      // across reloads, not worth surfacing an error for.
    }
  }

  const isLight = theme === "light";

  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={`Switch to ${isLight ? "dark" : "light"} theme`}
      aria-pressed={isLight}
      title={isLight ? "Light theme (flip down for dark)" : "Dark theme (flip up for light)"}
      className="fixed top-4 right-4 z-50 flex items-center gap-2 border border-line-bright bg-panel px-2.5 py-1.5 shadow-[0_0_8px_rgba(0,0,0,0.25)] transition-colors duration-150 hover:border-accent"
    >
      <span className="relative block h-7 w-4 shrink-0">
        {/* mounting screws, top and bottom of the plate */}
        <span
          aria-hidden="true"
          className="absolute left-1/2 top-[3px] h-[2px] w-[2px] -translate-x-1/2 rounded-full bg-ink-soft"
        />
        <span
          aria-hidden="true"
          className="absolute left-1/2 bottom-[3px] h-[2px] w-[2px] -translate-x-1/2 rounded-full bg-ink-soft"
        />
        {/* the paddle — flipped up for light, down for dark, like a wall switch */}
        <span
          aria-hidden="true"
          className={`absolute left-1/2 h-3 w-2.5 -translate-x-1/2 border transition-[top] duration-150 ease-out ${
            isLight ? "top-[4px] border-accent bg-accent" : "top-[15px] border-ink bg-ink-soft"
          }`}
        />
      </span>
      <span className="text-xs font-mono uppercase tracking-wide text-ink-soft">
        {isLight ? "Light" : "Dark"}
      </span>
    </button>
  );
}
