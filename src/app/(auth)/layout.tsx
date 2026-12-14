import { ThemeToggle } from "@/components/theme-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return <div className="auth-layout"><div className="auth-theme-control"><ThemeToggle /></div>{children}</div>;
}
