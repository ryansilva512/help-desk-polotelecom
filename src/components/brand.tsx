"use client";

import { useState } from "react";
import Image from "next/image";
import { Headset } from "lucide-react";
import type { Branding } from "@/lib/branding";

export function Brand({ className = "brand", branding }: { className?: string; branding?: Branding }) {
  const [failedLogo, setFailedLogo] = useState("");
  const src = branding?.logoKey ? `/api/organization/branding/logo?v=${branding.logoVersion ?? ""}` : "";
  return <div className={className} aria-label={branding?.displayName ?? "Polo Desk"}>
    <span className="brand-mark" aria-hidden="true">{src && failedLogo !== src ? <Image src={src} width={36} height={36} unoptimized alt="" onError={() => setFailedLogo(src)} /> : <Headset size={19} strokeWidth={2.2} />}</span>
    <span>{branding?.displayName ?? "Polo Desk"}</span>
  </div>;
}
