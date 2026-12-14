import { notFound } from "next/navigation";
import { PERMISSIONS } from "@/lib/permissions";
import { getRequestContext } from "@/server/auth-context";
import "@/styles/admin-deletion.css";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const context = await getRequestContext();
  if (!context?.permissions.has(PERMISSIONS.ADMIN_ACCESS)) notFound();
  return children;
}
