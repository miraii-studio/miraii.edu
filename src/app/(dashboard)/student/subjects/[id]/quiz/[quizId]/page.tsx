import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { pageSubject } from "@/lib/subject-access";
import { Badge } from "@/components/ui/badges";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { fmtScore } from "@/lib/format";
import { startQuizAction, submitQuizAction } from "@/app/actions/exam";

export const dynamic = "force-dynamic";

export default async function StudentQuizPage({ params }: { params: Promise<{ id: string; quizId: string }> }) {
  const { id, quizId } = await params;
  const { session, subject } = await pageSubject(id, ["STUDENT"]);

  const quiz = await prisma.quiz.findFirst({
    where: { id: quizId, module: { subjectId: id } },
    include: { module: { select: { title: true } }, questions: { orderBy: { orderIndex: "asc" } } },
  });
  if (!quiz) notFound();
  const submission = await prisma.submission.findUnique({ where: { quizId_studentId: { quizId, studentId: session.sub } } });
  const assessment = subject.currentMode === "ASSESSMENT_MODE";
  const back = (
    <Link href={`/student/subjects/${id}`} className="text-sm text-primary-700 hover:underline">← {subject.title}</Link>
  );

  // 1) Belum mulai
  if (!submission) {
    return (
      <div className="max-w-xl space-y-4">
        {back}
        <h1 className="text-2xl font-bold text-slate-900">{quiz.title}</h1>
        <p className="text-sm text-slate-500">Modul: {quiz.module.title} · {quiz.questions.length} soal</p>
        {assessment && quiz.questions.length > 0 ? (
          <div className="card space-y-3">
            <p className="text-sm text-slate-600">Kuis ini hanya dapat dikerjakan satu kali. Setelah dimulai, selesaikan dan kirim jawaban Anda.</p>
            <ActionForm action={startQuizAction} resetOnSuccess={false}>
              <input type="hidden" name="quizId" value={quiz.id} />
              <SubmitButton>Mulai kuis</SubmitButton>
            </ActionForm>
          </div>
        ) : (
          <p className="rounded-lg bg-slate-100 px-4 py-3 text-sm text-slate-600">
            🔒 {quiz.questions.length === 0 ? "Kuis ini belum memiliki soal." : "Kuis terkunci. Guru akan membukanya melalui Assessment Mode."}
          </p>
        )}
      </div>
    );
  }

  // 2) Sedang mengerjakan (boleh lanjut walau mode berubah — grace submission)
  if (submission.status === "IN_PROGRESS") {
    return (
      <div className="max-w-3xl space-y-4">
        {back}
        <h1 className="text-2xl font-bold text-slate-900">{quiz.title}</h1>
        {!assessment && (
          <p className="rounded-lg bg-amber-50 px-4 py-2 text-sm text-amber-800">
            Guru telah mengubah kelas ke Learning Mode, namun Anda tetap boleh menyelesaikan dan mengirim kuis ini.
          </p>
        )}
        <ActionForm action={submitQuizAction} confirm="Kirim jawaban sekarang? Jawaban tidak dapat diubah setelah dikirim." resetOnSuccess={false} className="space-y-4">
          <input type="hidden" name="quizId" value={quiz.id} />
          {quiz.questions.map((q, i) => {
            const opts = Array.isArray(q.options) ? (q.options as string[]) : [];
            return (
              <fieldset key={q.id} className="card space-y-3">
                <legend className="sr-only">Soal {i + 1}</legend>
                <div className="flex justify-between gap-3">
                  <p className="whitespace-pre-wrap font-medium">{i + 1}. {q.text}</p>
                  <span className="shrink-0 text-xs text-slate-400">{q.points} poin</span>
                </div>
                {q.imagePath && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={`/api/files/question/${q.id}`} alt={`Gambar soal ${i + 1}`} className="max-h-72 rounded border" />
                )}
                {q.type === "MULTIPLE_CHOICE" ? (
                  <div className="space-y-2">
                    {opts.map((o, oi) => (
                      <label key={oi} className="flex cursor-pointer items-start gap-2 rounded-lg border border-slate-200 p-2 hover:bg-slate-50">
                        <input type="radio" name={`q_${q.id}`} value={oi} className="mt-1" />
                        <span className="text-sm"><strong>{String.fromCharCode(65 + oi)}.</strong> {o}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <textarea name={`q_${q.id}`} rows={5} maxLength={5000} placeholder="Tulis jawaban Anda…" className="input" />
                )}
              </fieldset>
            );
          })}
          <SubmitButton pendingText="Mengirim…">Kirim jawaban</SubmitButton>
        </ActionForm>
      </div>
    );
  }

  // 3) Sudah dikirim
  const showScore = submission.status === "GRADED" && subject.isScoreVisible;
  return (
    <div className="max-w-xl space-y-4">
      {back}
      <h1 className="text-2xl font-bold text-slate-900">{quiz.title}</h1>
      <div className="card space-y-2">
        <div className="flex items-center gap-2"><span className="text-sm text-slate-500">Status:</span> <Badge value={submission.status} /></div>
        {submission.status === "PENDING_REVIEW" && <p className="text-sm text-slate-600">Jawaban Anda sudah diterima. Guru masih menilai soal essay.</p>}
        {submission.status === "GRADED" &&
          (showScore ? (
            <div className="text-4xl font-bold text-primary-700">{fmtScore(submission.score)}<span className="text-base font-normal text-slate-400"> / 100</span></div>
          ) : (
            <p className="text-sm text-slate-600">Nilai sudah keluar, tetapi guru belum menampilkannya.</p>
          ))}
      </div>
    </div>
  );
}
