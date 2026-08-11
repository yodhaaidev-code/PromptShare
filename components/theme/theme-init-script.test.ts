import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { themeInitScript } from "./theme-init-script";
import { THEME_STORAGE_KEY } from "./theme-constants";

/**
 * The script is a raw string injected via dangerouslySetInnerHTML, not an
 * importable function — executing it via `new Function` is the only way
 * to test what it actually does, not just that the string looks right.
 */
function runInitScript() {
  new Function(themeInitScript)();
}

describe("themeInitScript", () => {
  beforeEach(() => {
    document.documentElement.removeAttribute("data-theme");
    window.localStorage.clear();
  });
  afterEach(() => {
    document.documentElement.removeAttribute("data-theme");
    window.localStorage.clear();
  });

  it("sets data-theme=dark when that's what's stored", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "dark");
    runInitScript();
    expect(document.documentElement.getAttribute("data-theme")).toBe("dark");
  });

  it("leaves no attribute when light is stored", () => {
    window.localStorage.setItem(THEME_STORAGE_KEY, "light");
    runInitScript();
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("leaves no attribute when nothing is stored — light is the true default", () => {
    runInitScript();
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);
  });

  it("never throws even if localStorage access itself fails", () => {
    const original = Storage.prototype.getItem;
    Storage.prototype.getItem = () => {
      throw new Error("blocked");
    };

    expect(() => runInitScript()).not.toThrow();
    expect(document.documentElement.hasAttribute("data-theme")).toBe(false);

    Storage.prototype.getItem = original;
  });
});
