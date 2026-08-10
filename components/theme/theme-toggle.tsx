"use client";

import { useEffect, useState } from "react";
import { THEME_STORAGE_KEY } from "./theme-constants";

/**
 * Manual, remembered opt-in — dark stays the default in every fresh
 * browser (no prefers-color-scheme wiring), matching the original
 * single-theme design. See theme-init-script.ts for how the choice is
 * applied before first paint, avoiding a flash of the wrong theme.
 */
export function ThemeToggle() {
  // Assume dark (the default for anyone without a stored preference) so
  // the button renders immediately instead of popping in after mount;
  // corrected below within the same frame if the init script set light.
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    // queueMicrotask (not a direct call) keeps this in "callback reacting
    // to an external system" shape rather than "mirroring state directly
    // in the effect body" — same eslint react-hooks/set-state-in-effect
    // consideration as components/auth/username-form.tsx. Runs before the
    // next paint either way, so there's no visible flash.
    queueMicrotask(() => {
      const current =
        document.documentElement.getAttribute("data-theme") === "light" ? "light" : "dark";
      setTheme(current);
    });
  }, []);

  function toggle() {
    const next = theme === "light" ? "dark" : "light";
    setTheme(next);
    if (next === "light") {
      document.documentElement.setAttribute("data-theme", "light");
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
      className="fixed bottom-4 right-4 z-50 h-11 w-6 border border-line-bright bg-transparent p-0 shadow-[0_0_6px_rgba(0,0,0,0.35)] transition-colors duration-150 hover:border-accent"
    >
      <span className="relative block h-full w-full">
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
          className={`absolute left-1/2 h-4 w-3 -translate-x-1/2 border transition-[top] duration-150 ease-out ${
            isLight ? "top-[6px] border-accent bg-accent" : "top-[22px] border-ink bg-ink-soft"
          }`}
        />
      </span>
    </button>
  );
}
