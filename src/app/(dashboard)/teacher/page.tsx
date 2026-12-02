import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole, getContractContext } from "@/lib/auth/guards";
import { Badge, Field } from "@/components/ui/badges";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { createSubjectAction } from "@/app/actions/subjects";

export const metadata = { title: "Guru" };
export const dynamic = "force-dynamic";

export default async function TeacherPage() {
  const session = await requireRole("TEACHER");
  const ctx = await getContractContext(session.sub, "TEACHER");
  const teacher = await prisma.user.findUnique({
    where: { id: session.sub },
    include: { school: { select: { id: true, maxSubjects: true, schoolCode: true, _count: { select: { subjects: true } } } } },
  });
  const subjects = await prisma.subject.findMany({
    where: { teacherId: session.sub },
    orderBy: { createdAt: "desc" },
    include: { _count: { select: { enrollments: true, modules: true } } },
  });
  const school = teacher?.school;
  const full = school ? school._count.subjects >= school.maxSubjects : false;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Mata Pelajaran Saya</h1>
        <p className="text-sm text-slate-500">
          {ctx.schoolName}
          {school && ` · kuota sekolah ${school._count.subjects}/${school.maxSubjects}`}
        </p>
      </div>

      {ctx.access.canWrite && (
        <div className="card">
          <ActionForm action={createSubjectAction} className="flex flex-wrap items-end gap-3">
            <div className="min-w-64 flex-1">
              <Field label="Buat mata pelajaran baru" hint={full ? "Kuota mata pelajaran sekolah sudah penuh." : "Kode mapel untuk siswa dibuat otomatis."}>
                <input name="title" required minLength={3} disabled={full} placeholder="mis. Biologi Kelas X" className="input" />
              </Field>
            </div>
            <SubmitButton>+ Buat mapel</SubmitButton>
          </ActionForm>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {subjects.map((s) => (
          <Link key={s.id} href={`/teacher/subjects/${s.id}`} className="card transition hover:border-primary-300 hover:shadow">
            <div className="font-semibold text-slate-900">{s.title}</div>
            <div className="mt-1 font-mono text-xs text-slate-500">Kode: {s.subjectCode}</div>
            <div className="mt-3 flex items-center justify-between text-xs text-slate-500">
              <Badge value={s.currentMode} />
              <span>{s._count.enrollments} siswa · {s._count.modules} modul</span>
            </div>
          </Link>
        ))}
        {subjects.length === 0 && <p className="text-sm text-slate-400">Belum ada mata pelajaran.</p>}
      </div>
    </div>
  );
}
