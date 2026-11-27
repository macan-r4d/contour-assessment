import { AppShell } from "@/components/layout/app-shell";
import { requireAdmin } from "@/server/auth/page-guards";

/**
 * Every page under `/admin` is gated here rather than individually, so adding
 * a new admin page cannot accidentally ship without a role check.
 */
export default async function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const actor = await requireAdmin();

  return <AppShell actor={actor}>{children}</AppShell>;
}
