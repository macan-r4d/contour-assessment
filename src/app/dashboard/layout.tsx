import { AppShell } from "@/components/layout/app-shell";
import { requireStudent } from "@/server/auth/page-guards";

/**
 * Gated once here so every page beneath inherits it, the mirror of
 * `src/app/admin/layout.tsx`.
 */
export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await requireStudent();

  return <AppShell actor={actor}>{children}</AppShell>;
}
