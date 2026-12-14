import { describe, expect, it } from "vitest";
import { isThemePreference, resolveTheme, THEME_STORAGE_KEY, themeBootstrapScript } from "@/lib/theme";

describe("theme preferences", () => {
  it("accepts only supported preferences", () => {
    expect(isThemePreference("system")).toBe(true);
    expect(isThemePreference("light")).toBe(true);
    expect(isThemePreference("dark")).toBe(true);
    expect(isThemePreference("contrast")).toBe(false);
    expect(isThemePreference(null)).toBe(false);
  });

  it("resolves system preference and preserves explicit choices", () => {
    expect(resolveTheme("system", true)).toBe("dark");
    expect(resolveTheme("system", false)).toBe("light");
    expect(resolveTheme("light", true)).toBe("light");
    expect(resolveTheme("dark", false)).toBe("dark");
  });

  it("bootstraps the theme before hydration using the persisted key", () => {
    expect(themeBootstrapScript).toContain(THEME_STORAGE_KEY);
    expect(themeBootstrapScript).toContain("prefers-color-scheme: dark");
    expect(themeBootstrapScript).toContain("document.documentElement.dataset.theme");
  });
});
