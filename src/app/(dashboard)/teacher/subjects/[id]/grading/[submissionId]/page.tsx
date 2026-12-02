import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { pageSubject } from "@/lib/subject-access";
import { Badge } from "@/components/ui/badges";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { fmtScore } from "@/lib/format";
import { gradeSubmissionAction } from "@/app/actions/grading";

export const dynamic = "force-dynamic";

export default async function GradeSubmissionPage({ params }: { params: Promise<{ id: string; submissionId: string }> }) {
  const { id, submissionId } = await params;
  const { access } = await pageSubject(id, ["TEACHER"]);
  const sub = await prisma.submission.findFirst({
    where: { id: submissionId, quiz: { module: { subjectId: id } } },
    include: {
      student: { select: { name: true, email: true } },
      quiz: { include: { questions: { orderBy: { orderIndex: "asc" } } } },
      answers: true,
    },
  });
  if (!sub || sub.status === "IN_PROGRESS") notFound();
  const byQ = new Map(sub.answers.map((a) => [a.questionId, a]));

  return (
    <div className="max-w-3xl space-y-4">
      <Link href={`/teacher/subjects/${id}/grading`} className="text-sm text-primary-700 hover:underline">← Daftar penilaian</Link>
      <div>
        <h1 className="text-2xl font-bold text-slate-900">{sub.student.name}</h1>
        <p className="text-sm text-slate-500">{sub.quiz.title} · <Badge value={sub.status} /> · Nilai: {fmtScore(sub.score)}</p>
      </div>
      {!access.canWrite && <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">{access.reason}</p>}

      <ActionForm action={gradeSubmissionAction} resetOnSuccess={false} className="space-y-4">
        <input type="hidden" name="submissionId" value={sub.id} />
        {sub.quiz.questions.map((q, i) => {
          const a = byQ.get(q.id);
          const opts = Array.isArray(q.options) ? (q.options as string[]) : [];
          return (
            <div key={q.id} className="card space-y-2">
              <div className="flex justify-between gap-3">
                <p className="whitespace-pre-wrap font-medium">{i + 1}. {q.text}</p>
                <span className="shrink-0 text-xs text-slate-400">{q.points} poin</span>
              </div>
              {q.imagePath && (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={`/api/files/question/${q.id}`} alt="Gambar soal" className="max-h-48 rounded border" />
              )}
              {q.type === "MULTIPLE_CHOICE" ? (
                <p className="text-sm">
                  Jawaban siswa: <strong>{a?.selectedOption != null ? `${String.fromCharCode(65 + a.selectedOption)}. ${opts[a.selectedOption]}` : "(kosong)"}</strong>{" "}
                  — {a?.selectedOption === q.correctOption ? <span className="text-emerald-700">benar</span> : <span className="text-red-600">salah</span>} (skor otomatis {a?.score ?? 0})
                </p>
              ) : a ? (
                <div className="space-y-2">
                  <div className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-sm">{a.essayText || <em className="text-slate-400">(kosong)</em>}</div>
                  <div className="flex flex-wrap items-end gap-3">
                    <label className="block">
                      <span className="mb-1 block text-xs font-medium text-slate-600">Nilai (0–{q.points})</span>
                      <input name={`score_${a.id}`} type="number" step="0.5" min={0} max={q.points} defaultValue={a.score ?? ""} disabled={!access.canWrite} className="input w-28" />
                    </label>
                    <label className="block min-w-48 flex-1">
                      <span className="mb-1 block text-xs font-medium text-slate-600">Catatan (opsional)</span>
                      <input name={`note_${a.id}`} defaultValue={a.teacherNote ?? ""} disabled={!access.canWrite} className="input" />
                    </label>
                  </div>
                </div>
              ) : null}
            </div>
          );
        })}
        {access.canWrite && <SubmitButton>Simpan penilaian</SubmitButton>}
      </ActionForm>
    </div>
  );
}
