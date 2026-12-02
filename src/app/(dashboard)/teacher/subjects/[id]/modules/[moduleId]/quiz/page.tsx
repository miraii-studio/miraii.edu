import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { pageSubject } from "@/lib/subject-access";
import { Field } from "@/components/ui/badges";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { QuestionFields } from "@/components/teacher/question-fields";
import { createQuizAction, deleteQuestionAction, deleteQuizAction, saveQuestionAction } from "@/app/actions/quiz";

export const dynamic = "force-dynamic";

export default async function QuizBuilderPage({ params }: { params: Promise<{ id: string; moduleId: string }> }) {
  const { id, moduleId } = await params;
  const { access } = await pageSubject(id, ["TEACHER"]);
  const mod = await prisma.module.findFirst({
    where: { id: moduleId, subjectId: id },
    include: {
      quiz: {
        include: {
          questions: { orderBy: { orderIndex: "asc" } },
          _count: { select: { submissions: true } },
        },
      },
    },
  });
  if (!mod) notFound();
  const quiz = mod.quiz;
  const locked = (quiz?._count.submissions ?? 0) > 0;
  const canEdit = access.canWrite && !locked;
  const totalPoints = quiz?.questions.reduce((n, q) => n + q.points, 0) ?? 0;

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/teacher/subjects/${id}`} className="text-sm text-primary-700 hover:underline">← Kembali ke mata pelajaran</Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Quiz Assessment — {mod.title}</h1>
        {quiz && <p className="text-sm text-slate-500">{quiz.questions.length} soal · total {totalPoints} poin · {quiz._count.submissions} pengerjaan</p>}
      </div>

      {!access.canWrite && <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">{access.reason}</p>}
      {locked && <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">Kuis sudah dikerjakan siswa, jadi soal dikunci agar nilai tetap konsisten.</p>}

      {!quiz ? (
        access.canWrite ? (
          <ActionForm action={createQuizAction} className="card flex flex-wrap items-end gap-3">
            <input type="hidden" name="moduleId" value={moduleId} />
            <div className="min-w-64 flex-1">
              <Field label="Judul kuis">
                <input name="title" defaultValue={`Kuis ${mod.title}`} className="input" />
              </Field>
            </div>
            <SubmitButton>Buat kuis</SubmitButton>
          </ActionForm>
        ) : (
          <p className="text-sm text-slate-400">Belum ada kuis.</p>
        )
      ) : (
        <>
          <ol className="space-y-4">
            {quiz.questions.map((q, i) => {
              const opts = Array.isArray(q.options) ? (q.options as string[]) : [];
              return (
                <li key={q.id} className="card space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="font-medium">
                      {i + 1}. {q.text}
                    </div>
                    <div className="flex items-center gap-2 text-xs text-slate-500">
                      <span>{q.type === "ESSAY" ? "Essay" : "Pilihan ganda"} · {q.points} poin</span>
                    </div>
                  </div>
                  {q.imagePath && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={`/api/files/question/${q.id}`} alt="Gambar soal" className="max-h-48 rounded border" />
                  )}
                  {q.type === "MULTIPLE_CHOICE" && (
                    <ul className="text-sm">
                      {opts.map((o, oi) => (
                        <li key={oi} className={oi === q.correctOption ? "font-semibold text-emerald-700" : "text-slate-600"}>
                          {String.fromCharCode(65 + oi)}. {o} {oi === q.correctOption && "✓"}
                        </li>
                      ))}
                    </ul>
                  )}
                  {canEdit && (
                    <div className="flex flex-wrap items-start gap-3">
                      <details className="flex-1">
                        <summary className="cursor-pointer text-sm text-slate-500">Edit soal</summary>
                        <ActionForm action={saveQuestionAction} upload={{ field: "image", kind: "question", webp: true }} className="mt-3" resetOnSuccess={false}>
                          <input type="hidden" name="quizId" value={quiz.id} />
                          <input type="hidden" name="questionId" value={q.id} />
                          <QuestionFields
                            defaults={{
                              type: q.type,
                              text: q.text,
                              points: q.points,
                              options: opts,
                              correct: q.correctOption ?? 0,
                              imageSrc: q.imagePath ? `/api/files/question/${q.id}` : undefined,
                            }}
                          />
                          <div className="mt-3"><SubmitButton pendingText="Menyimpan…">Simpan soal</SubmitButton></div>
                        </ActionForm>
                      </details>
                      <ActionForm action={deleteQuestionAction} confirm="Hapus soal ini?" resetOnSuccess={false}>
                        <input type="hidden" name="quizId" value={quiz.id} />
                        <input type="hidden" name="questionId" value={q.id} />
                        <SubmitButton className="btn-danger">Hapus</SubmitButton>
                      </ActionForm>
                    </div>
                  )}
                </li>
              );
            })}
            {quiz.questions.length === 0 && <li className="text-sm text-slate-400">Belum ada soal.</li>}
          </ol>

          {canEdit && (
            <section className="card">
              <h2 className="mb-3 font-semibold">Tambah soal</h2>
              <ActionForm action={saveQuestionAction} upload={{ field: "image", kind: "question", webp: true }}>
                <input type="hidden" name="quizId" value={quiz.id} />
                <QuestionFields />
                <div className="mt-3"><SubmitButton pendingText="Menyimpan…">Tambah soal</SubmitButton></div>
              </ActionForm>
            </section>
          )}

          {access.canWrite && (
            <section className="card border-red-200">
              <h2 className="mb-2 font-semibold text-red-700">Hapus kuis</h2>
              <p className="mb-3 text-sm text-slate-500">Menghapus seluruh soal{locked ? ", pengerjaan, dan nilai siswa" : ""}.</p>
              <ActionForm action={deleteQuizAction} confirm="Hapus kuis ini beserta semua datanya?" resetOnSuccess={false}>
                <input type="hidden" name="quizId" value={quiz.id} />
                <SubmitButton className="btn-danger">Hapus kuis</SubmitButton>
              </ActionForm>
            </section>
          )}
        </>
      )}
    </div>
  );
}
