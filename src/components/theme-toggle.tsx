"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Laptop, Moon, Sun } from "lucide-react";
import { isThemePreference, resolveTheme, THEME_STORAGE_KEY, type ThemePreference } from "@/lib/theme";

const options = [
  { value: "system", label: "Sistema", description: "Usar preferência do dispositivo", icon: Laptop },
  { value: "light", label: "Claro", description: "Sempre usar tema claro", icon: Sun },
  { value: "dark", label: "Escuro", description: "Sempre usar tema escuro", icon: Moon },
] as const;

function applyTheme(preference: ThemePreference) {
  const systemIsDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const resolved = resolveTheme(preference, systemIsDark);
  document.documentElement.dataset.theme = resolved;
  document.documentElement.dataset.themePreference = preference;
  document.documentElement.style.colorScheme = resolved;
}

export function ThemeToggle({ compact = false }: { compact?: boolean }) {
  const [preference, setPreference] = useState<ThemePreference>("system");
  const [open, setOpen] = useState(false);
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    const initial = isThemePreference(stored) ? stored : "system";
    applyTheme(initial);
    const frame = requestAnimationFrame(() => setPreference(initial));

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onSystemChange = () => {
      const current = window.localStorage.getItem(THEME_STORAGE_KEY);
      if (!current || current === "system") applyTheme("system");
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const next = isThemePreference(event.newValue) ? event.newValue : "system";
      setPreference(next);
      applyTheme(next);
    };
    const close = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    };
    media.addEventListener("change", onSystemChange);
    window.addEventListener("storage", onStorage);
    document.addEventListener("pointerdown", close);
    return () => {
      media.removeEventListener("change", onSystemChange);
      window.removeEventListener("storage", onStorage);
      document.removeEventListener("pointerdown", close);
      cancelAnimationFrame(frame);
    };
  }, []);

  function choose(next: ThemePreference) {
    window.localStorage.setItem(THEME_STORAGE_KEY, next);
    setPreference(next);
    applyTheme(next);
    setOpen(false);
  }

  const CurrentIcon = preference === "dark" ? Moon : preference === "light" ? Sun : Laptop;

  return (
    <div className="theme-control" ref={rootRef}>
      <button
        className={`icon-button${compact ? " icon-button-quiet" : ""}`}
        type="button"
        aria-label={`Tema: ${options.find(({ value }) => value === preference)?.label}. Alterar tema`}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        <CurrentIcon size={18} />
      </button>
      {open ? (
        <div className="theme-menu" role="menu" aria-label="Selecionar tema">
          <div className="menu-heading">Aparência</div>
          {options.map(({ value, label, description, icon: Icon }) => (
            <button className="theme-option" type="button" role="menuitemradio" aria-checked={preference === value} onClick={() => choose(value)} key={value}>
              <span className="theme-option-icon"><Icon size={17} /></span>
              <span><strong>{label}</strong><small>{description}</small></span>
              <Check className={preference === value ? "theme-check visible" : "theme-check"} size={16} />
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}
