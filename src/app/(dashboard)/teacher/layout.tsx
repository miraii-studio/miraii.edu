import { requireRole, getContractContext } from "@/lib/auth/guards";
import { DashboardShell } from "@/components/layout/dashboard-shell";
import { ContractBanner, ContractBlocked } from "@/components/layout/contract-banner";

export default async function TeacherLayout({ children }: { children: React.ReactNode }) {
  const session = await requireRole("TEACHER");
  const ctx = await getContractContext(session.sub, "TEACHER");

  return (
    <DashboardShell
      role="TEACHER"
      userName={session.name}
      nav={[{ href: "/teacher", label: "Mata Pelajaran" }]}
      banner={<ContractBanner ctx={ctx} />}
    >
      {ctx.access.allowed ? children : <ContractBlocked ctx={ctx} />}
    </DashboardShell>
  );
}
