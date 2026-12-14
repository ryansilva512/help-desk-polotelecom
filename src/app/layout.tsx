import type { Metadata } from "next";
import { Suspense } from "react";
import { Toaster } from "sonner";
import { NavigationFeedback } from "@/components/navigation-feedback";
import { themeBootstrapScript } from "@/lib/theme";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Polo Desk", template: "%s | Polo Desk" },
  description: "Central de atendimento e gestão de chamados da Polo Telecom.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="pt-BR" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: themeBootstrapScript }} /></head>
      <body>
        <Suspense fallback={null}><NavigationFeedback /></Suspense>
        {children}
        <Toaster richColors position="top-right" closeButton theme="system" toastOptions={{ className: "app-toast" }} />
      </body>
    </html>
  );
}
