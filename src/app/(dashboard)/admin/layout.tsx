import { requireRole } from "@/lib/auth/guards";
import { DashboardShell } from "@/components/layout/dashboard-shell";

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("SUPER_ADMIN");
  return (
    <DashboardShell
      role="SUPER_ADMIN"
      userName={session.name}
      nav={[
        { href: "/admin", label: "Sekolah" },
        { href: "/admin/subjects", label: "Mata Pelajaran" },
        { href: "/admin/games", label: "Game WebGL" },
      ]}
    >
      {children}
    </DashboardShell>
  );
}
