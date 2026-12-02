import { prisma } from "@/lib/prisma";
import { Badge } from "@/components/ui/badges";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { adminDeleteSubjectAction } from "@/app/actions/admin";

export const metadata = { title: "Admin · Mata Pelajaran" };
export const dynamic = "force-dynamic";

export default async function AdminSubjectsPage() {
  const subjects = await prisma.subject.findMany({
    orderBy: { createdAt: "desc" },
    include: { school: { select: { name: true } }, teacher: { select: { name: true } }, _count: { select: { enrollments: true, modules: true } } },
  });
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Semua Mata Pelajaran</h1>
      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-3">Mapel</th><th className="px-4 py-3">Sekolah</th><th className="px-4 py-3">Guru</th><th className="px-4 py-3">Mode</th><th className="px-4 py-3">Siswa</th><th className="px-4 py-3">Modul</th><th className="px-4 py-3" /></tr>
          </thead>
          <tbody>
            {subjects.map((s) => (
              <tr key={s.id} className="border-b last:border-0">
                <td className="px-4 py-3"><div className="font-medium">{s.title}</div><div className="font-mono text-xs text-slate-400">{s.subjectCode}</div></td>
                <td className="px-4 py-3">{s.school.name}</td>
                <td className="px-4 py-3">{s.teacher.name}</td>
                <td className="px-4 py-3"><Badge value={s.currentMode} /></td>
                <td className="px-4 py-3">{s._count.enrollments}</td>
                <td className="px-4 py-3">{s._count.modules}</td>
                <td className="px-4 py-3">
                  <ActionForm action={adminDeleteSubjectAction} confirm="Hapus mapel ini beserta seluruh modul, kuis, dan nilai?" resetOnSuccess={false}>
                    <input type="hidden" name="id" value={s.id} />
                    <SubmitButton className="btn-danger">Hapus</SubmitButton>
                  </ActionForm>
                </td>
              </tr>
            ))}
            {subjects.length === 0 && <tr><td colSpan={7} className="px-4 py-8 text-center text-slate-400">Belum ada mata pelajaran.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
