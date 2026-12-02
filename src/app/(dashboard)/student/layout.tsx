import { requireRole, getContractContext } from "@/lib/auth/guards";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ContractBlocked } from "@/components/layout/contract-banner";

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("STUDENT");
  const ctx = await getContractContext(session.sub, "STUDENT");

  return (
    <DashboardShell role="STUDENT" userName={session.name} nav={[{ href: "/student", label: "Kelas Saya" }]}>
      {ctx.access.allowed ? children : <ContractBlocked ctx={ctx} />}
    </DashboardShell>
  );
}
