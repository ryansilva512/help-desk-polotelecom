"use client";

import { useEffect, useRef, useState } from "react";
import { usePathname, useSearchParams } from "next/navigation";

export function NavigationFeedback() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const [pending, setPending] = useState(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout>>(undefined);

  useEffect(() => {
    document.documentElement.removeAttribute("data-navigating");
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    const frame = requestAnimationFrame(() => setPending(false));
    return () => cancelAnimationFrame(frame);
  }, [pathname, searchParams]);

  useEffect(() => {
    function startNavigation(event: MouseEvent) {
      if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      const anchor = (event.target as Element | null)?.closest("a");
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;
      const destination = new URL(anchor.href, window.location.href);
      if (destination.origin !== window.location.origin || destination.href === window.location.href) return;
      setPending(true);
      document.documentElement.dataset.navigating = "true";
      timeoutRef.current = setTimeout(() => {
        setPending(false);
        document.documentElement.removeAttribute("data-navigating");
      }, 15_000);
    }
    document.addEventListener("click", startNavigation, true);
    return () => {
      document.removeEventListener("click", startNavigation, true);
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    };
  }, []);

  return (
    <div className={`navigation-progress${pending ? " visible" : ""}`} role="status" aria-live="polite" aria-label={pending ? "Carregando próxima página" : undefined}>
      <span />
    </div>
  );
}
