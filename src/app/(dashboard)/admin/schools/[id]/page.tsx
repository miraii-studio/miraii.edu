import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { syncSchoolStatus } from "@/lib/contract-sync";
import { computeContractStatus, daysLeftInGrace, graceEndsAt } from "@/lib/contract";
import { fmtDate, toDateInput } from "@/lib/format";
import { Badge, Field } from "@/components/ui/badges";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { SchoolForm } from "@/components/admin/school-form";
import { deleteSchoolAction, renewSchoolAction, setSuspendedAction, updateSchoolAction } from "@/app/actions/admin";

export const dynamic = "force-dynamic";

export default async function SchoolDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const found = await prisma.school.findUnique({
    where: { id },
    include: {
      teachers: { select: { id: true, name: true, email: true } },
      subjects: { include: { teacher: { select: { name: true } }, _count: { select: { enrollments: true, modules: true } } } },
    },
  });
  if (!found) notFound();
  const school = await syncSchoolStatus(found);
  const status = computeContractStatus(school.contractEnd);
  const pct = Math.min(100, (school.usedStorageMb / school.maxStorageMb) * 100);

  return (
    <div className="space-y-6">
      <div>
        <Link href="/admin" className="text-sm text-primary-700 hover:underline">← Semua sekolah</Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-900">{school.name}</h1>
          <Badge value={status} />
          {school.isSuspended && <Badge value="SUSPENDED" />}
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Kode sekolah: <span className="font-mono font-semibold">{school.schoolCode}</span> · Kontrak {fmtDate(school.contractStart)} – {fmtDate(school.contractEnd)}
          {status === "GRACE_PERIOD" && ` · masa tenggang s/d ${fmtDate(graceEndsAt(school.contractEnd))} (sisa ${daysLeftInGrace(school.contractEnd)} hari)`}
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-3">
        <div className="card">
          <div className="text-xs uppercase text-slate-500">Mata pelajaran</div>
          <div className="text-2xl font-bold">{school.subjects.length} <span className="text-base font-normal text-slate-400">/ {school.maxSubjects}</span></div>
        </div>
        <div className="card">
          <div className="text-xs uppercase text-slate-500">Storage</div>
          <div className="text-2xl font-bold">{school.usedStorageMb.toFixed(1)} <span className="text-base font-normal text-slate-400">/ {school.maxStorageMb} MB</span></div>
          <div className="mt-2 h-2 rounded-full bg-slate-100"><div className="h-2 rounded-full bg-primary" style={{ width: `${pct}%` }} /></div>
        </div>
        <div className="card">
          <div className="text-xs uppercase text-slate-500">Guru terdaftar</div>
          <div className="text-2xl font-bold">{school.teachers.length}</div>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-semibold">Perpanjang kontrak (Renew)</h2>
          <ActionForm action={renewSchoolAction} className="flex flex-wrap items-end gap-3" resetOnSuccess={false}>
            <input type="hidden" name="id" value={school.id} />
            <Field label="Tanggal berakhir baru">
              <input name="contractEnd" type="date" required defaultValue={toDateInput(school.contractEnd)} className="input" />
            </Field>
            <SubmitButton>Perpanjang</SubmitButton>
          </ActionForm>
          <p className="mt-2 text-xs text-slate-400">Jika tanggal baru di masa depan, status otomatis kembali ACTIVE.</p>
          <div className="mt-5 border-t pt-4">
            <h3 className="mb-2 text-sm font-semibold">Suspend</h3>
            <ActionForm action={setSuspendedAction} confirm={school.isSuspended ? undefined : "Tangguhkan sekolah ini? Guru & siswa tidak dapat masuk."} resetOnSuccess={false}>
              <input type="hidden" name="id" value={school.id} />
              <input type="hidden" name="suspended" value={school.isSuspended ? "false" : "true"} />
              <SubmitButton className={school.isSuspended ? "btn-primary" : "btn-danger"}>
                {school.isSuspended ? "Cabut suspend" : "Suspend sekolah"}
              </SubmitButton>
            </ActionForm>
          </div>
        </section>

        <section className="card">
          <h2 className="mb-3 font-semibold">Ubah data sekolah</h2>
          <SchoolForm
            action={updateSchoolAction}
            submitLabel="Simpan perubahan"
            initial={{
              id: school.id,
              name: school.name,
              maxSubjects: school.maxSubjects,
              maxStorageMb: school.maxStorageMb,
              contractStart: toDateInput(school.contractStart),
              contractEnd: toDateInput(school.contractEnd),
            }}
          />
        </section>
      </div>

      <section className="card overflow-x-auto p-0">
        <h2 className="px-5 pt-4 font-semibold">Mata pelajaran</h2>
        <table className="mt-3 w-full text-left text-sm">
          <thead className="border-y bg-slate-50 text-xs uppercase text-slate-500">
            <tr><th className="px-4 py-2">Judul</th><th className="px-4 py-2">Kode</th><th className="px-4 py-2">Guru</th><th className="px-4 py-2">Siswa</th><th className="px-4 py-2">Modul</th></tr>
          </thead>
          <tbody>
            {school.subjects.map((s) => (
              <tr key={s.id} className="border-b last:border-0">
                <td className="px-4 py-2 font-medium">{s.title}</td>
                <td className="px-4 py-2 font-mono text-xs">{s.subjectCode}</td>
                <td className="px-4 py-2">{s.teacher.name}</td>
                <td className="px-4 py-2">{s._count.enrollments}</td>
                <td className="px-4 py-2">{s._count.modules}</td>
              </tr>
            ))}
            {school.subjects.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">Belum ada mata pelajaran.</td></tr>}
          </tbody>
        </table>
      </section>

      <section className="card border-red-200">
        <h2 className="mb-2 font-semibold text-red-700">Hapus sekolah</h2>
        <p className="mb-3 text-sm text-slate-500">Hanya bisa jika sekolah belum memiliki mata pelajaran.</p>
        <ActionForm action={deleteSchoolAction} confirm="Hapus sekolah ini secara permanen?" resetOnSuccess={false}>
          <input type="hidden" name="id" value={school.id} />
          <SubmitButton className="btn-danger">Hapus sekolah</SubmitButton>
        </ActionForm>
      </section>
    </div>
  );
}
