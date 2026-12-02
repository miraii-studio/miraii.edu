import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { computeContractStatus, daysLeftInGrace } from "@/lib/contract";
import { syncSchoolStatus } from "@/lib/contract-sync";
import { fmtDate } from "@/lib/format";
import { Badge } from "@/components/ui/badges";
import { SchoolForm } from "@/components/admin/school-form";
import { createSchoolAction } from "@/app/actions/admin";

export const metadata = { title: "Admin · Sekolah" };
export const dynamic = "force-dynamic";

export default async function AdminPage() {
  const rows = await prisma.school.findMany({
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { subjects: true, teachers: true } } },
  });
  const schools = await Promise.all(rows.map(async (s) => ({ ...(await syncSchoolStatus(s)), _count: s._count })));

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">School Room</h1>
        <p className="text-sm text-slate-500">Kelola sekolah, kuota, dan siklus kontrak.</p>
      </div>

      <details className="card">
        <summary className="cursor-pointer font-semibold text-primary-700">+ Buat School Room baru</summary>
        <div className="mt-4">
          <SchoolForm action={createSchoolAction} submitLabel="Buat sekolah" />
        </div>
      </details>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Sekolah</th>
              <th className="px-4 py-3">Kode</th>
              <th className="px-4 py-3">Mapel</th>
              <th className="px-4 py-3">Storage</th>
              <th className="px-4 py-3">Berakhir</th>
              <th className="px-4 py-3">Status</th>
            </tr>
          </thead>
          <tbody>
            {schools.map((s) => {
              const status = computeContractStatus(s.contractEnd);
              return (
                <tr key={s.id} className="border-b last:border-0">
                  <td className="px-4 py-3">
                    <Link href={`/admin/schools/${s.id}`} className="font-medium text-primary-700 hover:underline">
                      {s.name}
                    </Link>
                    <div className="text-xs text-slate-400">{s._count.teachers} guru</div>
                  </td>
                  <td className="px-4 py-3 font-mono text-xs">{s.schoolCode}</td>
                  <td className="px-4 py-3">{s._count.subjects} / {s.maxSubjects}</td>
                  <td className="px-4 py-3">{s.usedStorageMb.toFixed(1)} / {s.maxStorageMb} MB</td>
                  <td className="px-4 py-3">{fmtDate(s.contractEnd)}</td>
                  <td className="space-x-1 px-4 py-3">
                    <Badge value={status} />
                    {s.isSuspended && <Badge value="SUSPENDED" />}
                    {status === "GRACE_PERIOD" && <span className="text-xs text-slate-500">sisa {daysLeftInGrace(s.contractEnd)} hari</span>}
                  </td>
                </tr>
              );
            })}
            {schools.length === 0 && (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-slate-400">Belum ada sekolah.</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
