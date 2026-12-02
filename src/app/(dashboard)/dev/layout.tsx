import { requireRole } from "@/lib/auth/guards";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default async function DevLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("GAME_DEV");
  return (
    <DashboardShell role="GAME_DEV" userName={session.name} nav={[{ href: "/dev", label: "Antrean Game" }]}>
      {children}
    </DashboardShell>
  );
}
