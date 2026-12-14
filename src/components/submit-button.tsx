"use client";

import { useFormStatus } from "react-dom";
import { LoaderCircle } from "lucide-react";

export function SubmitButton({ children, className = "button button-primary", disabled = false, pendingText = "Salvando..." }: { children: React.ReactNode; className?: string; disabled?: boolean; pendingText?: string }) {
  const { pending } = useFormStatus();
  return <button className={className} type="submit" disabled={pending || disabled} aria-busy={pending}>{pending ? <LoaderCircle className="animate-spin" size={17} /> : null}{pending ? pendingText : children}</button>;
}
