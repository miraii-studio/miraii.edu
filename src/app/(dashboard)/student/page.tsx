import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { requireRole } from "@/lib/auth/guards";
import { Badge, Field } from "@/components/ui/badges";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { joinSubjectAction } from "@/app/actions/subjects";

export const metadata = { title: "Siswa" };
export const dynamic = "force-dynamic";

export default async function StudentPage() {
  const session = await requireRole("STUDENT");
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId: session.sub },
    include: { subject: { include: { teacher: { select: { name: true } }, school: { select: { name: true } } } } },
    orderBy: { joinedAt: "desc" },
  });

  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-bold text-slate-900">Kelas Saya</h1>

      <div className="card">
        <ActionForm action={joinSubjectAction} className="flex flex-wrap items-end gap-3">
          <div className="min-w-64 flex-1">
            <Field label="Join mata pelajaran" hint="Masukkan kode dari guru, mis. BIO-4410">
              <input name="subjectCode" required placeholder="KODE-0000" className="input uppercase" />
            </Field>
          </div>
          <SubmitButton>Gabung</SubmitButton>
        </ActionForm>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {enrollments.map((e) => (
          <Link key={e.id} href={`/student/subjects/${e.subject.id}`} className="card transition hover:border-primary-300 hover:shadow">
            <div className="font-semibold text-slate-900">{e.subject.title}</div>
            <div className="mt-1 text-xs text-slate-500">{e.subject.school.name} · Guru: {e.subject.teacher.name}</div>
            <div className="mt-3"><Badge value={e.subject.currentMode} /></div>
          </Link>
        ))}
        {enrollments.length === 0 && <p className="text-sm text-slate-400">Belum bergabung ke mata pelajaran. Masukkan kode dari guru di atas.</p>}
      </div>
    </div>
  );
}
