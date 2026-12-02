"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { run, str, UserError, type FormState } from "@/lib/action";
import { getSubjectCtx } from "@/lib/subject-access";
import { computeSubmission } from "@/lib/grading";

/** Panel penilaian essay. Nilai kuis final dihitung otomatis saat seluruh essay sudah dinilai. */
export async function gradeSubmissionAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const submission = await prisma.submission.findUnique({
      where: { id: str(fd, "submissionId") },
      include: {
        answers: true,
        quiz: { include: { questions: true, module: { select: { subjectId: true } } } },
      },
    });
    if (!submission) throw new UserError("Pengerjaan tidak ditemukan.");
    const subjectId = submission.quiz.module.subjectId;
    await getSubjectCtx(subjectId, ["TEACHER"], true);
    if (submission.status === "IN_PROGRESS") throw new UserError("Siswa belum mengirim jawaban.");

    const qById = new Map(submission.quiz.questions.map((q) => [q.id, q]));
    const updates = [];
    const finalAnswers = submission.answers.map((a) => ({ ...a }));

    for (const a of finalAnswers) {
      const q = qById.get(a.questionId);
      if (!q || q.type !== "ESSAY") continue;
      const raw = str(fd, `score_${a.id}`);
      const note = str(fd, `note_${a.id}`).slice(0, 1000) || null;
      let score: number | null = null;
      if (raw !== "") {
        score = Number(raw.replace(",", "."));
        if (!Number.isFinite(score) || score < 0 || score > q.points)
          throw new UserError(`Nilai essay harus antara 0 dan ${q.points}.`);
      }
      a.score = score;
      updates.push(prisma.answer.update({ where: { id: a.id }, data: { score, teacherNote: note } }));
    }

    const result = computeSubmission(
      submission.quiz.questions,
      finalAnswers.map((a) => ({ questionId: a.questionId, selectedOption: a.selectedOption, score: a.score })),
    );
    updates.push(prisma.submission.update({ where: { id: submission.id }, data: { status: result.status, score: result.score } }));
    await prisma.$transaction(updates);

    revalidatePath(`/teacher/subjects/${subjectId}/grading`);
    revalidatePath(`/teacher/subjects/${subjectId}/grades`);
    return {
      ok:
        result.status === "GRADED"
          ? `Semua essay dinilai. Nilai kuis: ${result.score}.`
          : `Tersimpan. Masih ada ${result.pendingEssay} essay yang belum dinilai (status PENDING_REVIEW).`,
    };
  });
}
