"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { run, str, UserError, type FormState } from "@/lib/action";
import { getSubjectCtx } from "@/lib/subject-access";
import { computeSubmission, scoreMultipleChoice, type GradeAnswer } from "@/lib/grading";

async function loadQuiz(quizId: string) {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: { module: { select: { subjectId: true } }, questions: { orderBy: { orderIndex: "asc" } } },
  });
  if (!quiz) throw new UserError("Kuis tidak ditemukan.");
  return quiz;
}

/** Mulai kuis: hanya saat ASSESSMENT_MODE dan hanya sekali per siswa. */
export async function startQuizAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const quiz = await loadQuiz(str(fd, "quizId"));
    const subjectId = quiz.module.subjectId;
    const { session, subject } = await getSubjectCtx(subjectId, ["STUDENT"]);

    const existing = await prisma.submission.findUnique({ where: { quizId_studentId: { quizId: quiz.id, studentId: session.sub } } });
    if (!existing) {
      // Edge case #1: siswa baru tidak dapat memulai sesi saat bukan Assessment Mode.
      if (subject.currentMode !== "ASSESSMENT_MODE") throw new UserError("Kuis belum dibuka. Tunggu guru mengaktifkan Assessment Mode.");
      if (quiz.questions.length === 0) throw new UserError("Kuis ini belum memiliki soal.");
      try {
        await prisma.submission.create({ data: { quizId: quiz.id, studentId: session.sub } });
      } catch (e) {
        // Klik ganda / race: submission sudah ada -> lanjutkan saja.
        if (!(e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002")) throw e;
      }
    }
    revalidatePath(`/student/subjects/${subjectId}/quiz/${quiz.id}`);
    redirect(`/student/subjects/${subjectId}/quiz/${quiz.id}`);
  });
}

/** Kirim jawaban. Siswa yang sudah IN_PROGRESS tetap boleh submit walau mode sudah berubah (grace submission). */
export async function submitQuizAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const quiz = await loadQuiz(str(fd, "quizId"));
    const subjectId = quiz.module.subjectId;
    const { session } = await getSubjectCtx(subjectId, ["STUDENT"]);

    const submission = await prisma.submission.findUnique({ where: { quizId_studentId: { quizId: quiz.id, studentId: session.sub } } });
    if (!submission) throw new UserError("Anda belum memulai kuis ini.");
    if (submission.status !== "IN_PROGRESS") throw new UserError("Jawaban sudah dikirim sebelumnya.");

    const rows = quiz.questions.map((q) => {
      const raw = fd.get(`q_${q.id}`);
      const value = typeof raw === "string" ? raw : "";
      if (q.type === "MULTIPLE_CHOICE") {
        const n = Number.parseInt(value, 10);
        const opts = Array.isArray(q.options) ? q.options.length : 0;
        const selectedOption = Number.isInteger(n) && n >= 0 && n < opts ? n : null;
        return { q, selectedOption, essayText: null as string | null, score: scoreMultipleChoice(q, selectedOption) as number | null };
      }
      return { q, selectedOption: null, essayText: value.trim().slice(0, 5000), score: null };
    });

    const gradeAnswers: GradeAnswer[] = rows.map((r) => ({ questionId: r.q.id, selectedOption: r.selectedOption, score: r.q.type === "MULTIPLE_CHOICE" ? r.score : null }));
    const result = computeSubmission(quiz.questions, gradeAnswers);

    await prisma.$transaction(async (tx) => {
      // Klaim atomik: hanya satu pengiriman yang berhasil.
      const claimed = await tx.submission.updateMany({
        where: { id: submission.id, status: "IN_PROGRESS" },
        data: { status: result.status, score: result.score, submittedAt: new Date() },
      });
      if (claimed.count === 0) throw new UserError("Jawaban sudah dikirim sebelumnya.");
      await tx.answer.createMany({
        data: rows.map((r) => ({
          submissionId: submission.id,
          questionId: r.q.id,
          selectedOption: r.selectedOption,
          essayText: r.essayText,
          score: r.q.type === "MULTIPLE_CHOICE" ? r.score : null,
        })),
      });
    });

    revalidatePath(`/student/subjects/${subjectId}`);
    redirect(`/student/subjects/${subjectId}/quiz/${quiz.id}`);
  });
}
