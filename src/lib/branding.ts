import type { CSSProperties } from "react";

export type Branding = { displayName: string; primaryColor: string; menuColor: string; logoKey?: string; logoVersion?: string };
export const DEFAULT_BRANDING: Branding = { displayName: "Polo Desk", primaryColor: "#2c74d6", menuColor: "#0b2c59" };
export function parseBranding(settings: Record<string, unknown> | null): Branding {
  const value = settings?.branding;
  if (!value || typeof value !== "object" || Array.isArray(value)) return DEFAULT_BRANDING;
  const data = value as Record<string, unknown>;
  return { displayName: typeof data.displayName === "string" && data.displayName.trim() ? data.displayName.slice(0, 80) : DEFAULT_BRANDING.displayName, primaryColor: validColor(data.primaryColor) ? data.primaryColor : DEFAULT_BRANDING.primaryColor, menuColor: validColor(data.menuColor) ? data.menuColor : DEFAULT_BRANDING.menuColor, ...(typeof data.logoKey === "string" ? { logoKey: data.logoKey } : {}), ...(typeof data.logoVersion === "string" ? { logoVersion: data.logoVersion } : {}) };
}
export function validColor(value: unknown): value is string { return typeof value === "string" && /^#[0-9a-f]{6}$/i.test(value); }
function rgb(color: string) { return [1, 3, 5].map(start => parseInt(color.slice(start, start + 2), 16)); }
function luminance(color: string) { return rgb(color).map(value => { const n = value / 255; return n <= .04045 ? n / 12.92 : ((n + .055) / 1.055) ** 2.4; }).reduce((sum, n, i) => sum + n * [0.2126, 0.7152, 0.0722][i]!, 0); }
export function contrastText(color: string) { return luminance(color) > .179 ? "#000000" : "#ffffff"; }
function mix(color: string, target: number, amount: number) { return `#${rgb(color).map(n => Math.round(n + (target - n) * amount).toString(16).padStart(2, "0")).join("")}`; }
function blend(color: string, other: string, amount: number) { const target = rgb(other); return `#${rgb(color).map((n, i) => Math.round(n + (target[i]! - n) * amount).toString(16).padStart(2, "0")).join("")}`; }
function accentFor(color: string, background: string) {
  let result = color;
  for (let step = 0; step <= 10; step++) {
    result = mix(color, luminance(background) > .179 ? 0 : 255, step / 10);
    const a = luminance(result), b = luminance(background);
    if ((Math.max(a, b) + .05) / (Math.min(a, b) + .05) >= 4.5) break;
  }
  return result;
}
export function brandingStyle(brand: Branding): CSSProperties {
  const menuText = contrastText(brand.menuColor);
  const menuHover = blend(brand.menuColor, menuText, .07);
  const menuActive = blend(brand.menuColor, brand.primaryColor, .25);
  return {
    "--org-primary": brand.primaryColor, "--org-primary-text": contrastText(brand.primaryColor),
    "--org-primary-light": mix(brand.primaryColor, 255, .85), "--org-primary-dark": mix(brand.primaryColor, 0, .3),
    "--org-accent-light": accentFor(brand.primaryColor, "#ffffff"), "--org-accent-dark": accentFor(brand.primaryColor, "#172231"),
    "--org-menu": brand.menuColor, "--org-menu-text": menuText,
    "--org-menu-hover": menuHover, "--org-menu-hover-text": contrastText(menuHover),
    "--org-menu-active": menuActive, "--org-menu-active-text": contrastText(menuActive),
    "--org-menu-muted": accentFor(blend(brand.menuColor, menuText, .72), brand.menuColor),
  } as CSSProperties;
}
