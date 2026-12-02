import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { pageSubject } from "@/lib/subject-access";
import { Badge } from "@/components/ui/badges";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { ModuleBuilder } from "@/components/teacher/module-builder";
import { deleteSubjectAction, setModeAction, setScoreVisibleAction } from "@/app/actions/subjects";

export const dynamic = "force-dynamic";

export default async function TeacherSubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { subject, access } = await pageSubject(id, ["TEACHER"]);
  const canWrite = access.canWrite;
  const [students, pending] = await Promise.all([
    prisma.enrollment.count({ where: { subjectId: id } }),
    prisma.submission.count({ where: { status: "PENDING_REVIEW", quiz: { module: { subjectId: id } } } }),
  ]);
  const learning = subject.currentMode === "LEARNING_MODE";

  return (
    <div className="space-y-6">
      <div>
        <Link href="/teacher" className="text-sm text-primary-700 hover:underline">← Mata pelajaran</Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-900">{subject.title}</h1>
          <Badge value={subject.currentMode} />
        </div>
        <p className="mt-1 text-sm text-slate-500">
          Kode untuk siswa: <span className="rounded bg-slate-100 px-2 py-0.5 font-mono font-semibold text-slate-800">{subject.subjectCode}</span> · {students} siswa terdaftar
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <section className="card lg:col-span-2">
          <h2 className="font-semibold">Classroom Mode</h2>
          <p className="mt-1 text-sm text-slate-500">
            <strong>Learning Mode:</strong> materi &amp; game terbuka, kuis terkunci. <strong>Assessment Mode:</strong> materi &amp; game terkunci, hanya kuis terbuka.
            Siswa yang sudah mulai mengerjakan kuis tetap dapat menyelesaikannya jika Anda kembali ke Learning Mode.
          </p>
          {canWrite ? (
            <ActionForm action={setModeAction} className="mt-3 inline-flex rounded-lg border border-slate-200 p-1" resetOnSuccess={false}>
              <input type="hidden" name="subjectId" value={id} />
              <button name="mode" value="LEARNING_MODE" disabled={learning} className={`rounded-md px-4 py-1.5 text-sm font-medium ${learning ? "bg-primary text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                Learning
              </button>
              <button name="mode" value="ASSESSMENT_MODE" disabled={!learning} className={`rounded-md px-4 py-1.5 text-sm font-medium ${!learning ? "bg-orange-500 text-white" : "text-slate-600 hover:bg-slate-100"}`}>
                Assessment
              </button>
            </ActionForm>
          ) : (
            <p className="mt-3 text-sm text-amber-700">{access.reason}</p>
          )}
        </section>

        <section className="card">
          <h2 className="font-semibold">Nilai &amp; penilaian</h2>
          <div className="mt-3 flex flex-col gap-2">
            <Link href={`/teacher/subjects/${id}/grades`} className="btn-secondary">Rekap nilai</Link>
            <Link href={`/teacher/subjects/${id}/grading`} className="btn-secondary">
              Penilaian essay {pending > 0 && <span className="ml-2 rounded-full bg-amber-100 px-2 text-xs text-amber-700">{pending}</span>}
            </Link>
          </div>
          {canWrite && (
            <ActionForm action={setScoreVisibleAction} className="mt-3" resetOnSuccess={false}>
              <input type="hidden" name="subjectId" value={id} />
              <input type="hidden" name="visible" value={subject.isScoreVisible ? "false" : "true"} />
              <p className="mb-2 text-xs text-slate-500">Nilai ke siswa: <strong>{subject.isScoreVisible ? "Ditampilkan" : "Disembunyikan"}</strong></p>
              <SubmitButton className="btn-secondary">{subject.isScoreVisible ? "Sembunyikan nilai" : "Tampilkan nilai"}</SubmitButton>
            </ActionForm>
          )}
        </section>
      </div>

      <ModuleBuilder subjectId={id} canWrite={canWrite} />

      {canWrite && (
        <section className="card border-red-200">
          <h2 className="font-semibold text-red-700">Hapus mata pelajaran</h2>
          <p className="mb-3 text-sm text-slate-500">Menghapus seluruh modul, file, kuis, dan nilai. Tidak dapat dibatalkan.</p>
          <ActionForm action={deleteSubjectAction} confirm="Hapus mata pelajaran ini secara permanen?" resetOnSuccess={false}>
            <input type="hidden" name="subjectId" value={id} />
            <SubmitButton className="btn-danger">Hapus mata pelajaran</SubmitButton>
          </ActionForm>
        </section>
      )}
    </div>
  );
}
