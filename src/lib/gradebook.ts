import "server-only";
import { prisma } from "@/lib/prisma";
import { averageScore, type QuizOutcome } from "@/lib/grading";

export interface GradebookRow {
  studentId: string;
  name: string;
  email: string;
  cells: (QuizOutcome | undefined)[]; // sejajar dengan quizzes
  average: number | null;
  counted: number;
  pending: number;
}

/**
 * Rekap nilai satu mapel. Rata-rata akhir = rata-rata nilai kuis berstatus GRADED saja;
 * kuis PENDING_REVIEW (essay belum dinilai) dan yang belum dikerjakan tidak dihitung (PRD edge case #2).
 */
export async function buildGradebook(subjectId: string, onlyStudentId?: string) {
  const [quizzes, enrollments, subs] = await Promise.all([
    prisma.quiz.findMany({
      where: { module: { subjectId } },
      orderBy: { module: { orderIndex: "asc" } },
      select: { id: true, title: true },
    }),
    prisma.enrollment.findMany({
      where: { subjectId, ...(onlyStudentId ? { studentId: onlyStudentId } : {}) },
      include: { student: { select: { id: true, name: true, email: true } } },
      orderBy: { student: { name: "asc" } },
    }),
    prisma.submission.findMany({
      where: { quiz: { module: { subjectId } }, ...(onlyStudentId ? { studentId: onlyStudentId } : {}) },
      select: { quizId: true, studentId: true, status: true, score: true },
    }),
  ]);

  const key = (studentId: string, quizId: string) => `${studentId}:${quizId}`;
  const map = new Map(subs.map((s) => [key(s.studentId, s.quizId), { status: s.status, score: s.score } as QuizOutcome]));

  const rows: GradebookRow[] = enrollments.map((e) => {
    const cells = quizzes.map((q) => map.get(key(e.studentId, q.id)));
    const { average, counted } = averageScore(cells);
    return {
      studentId: e.student.id,
      name: e.student.name,
      email: e.student.email,
      cells,
      average,
      counted,
      pending: cells.filter((c) => c?.status === "PENDING_REVIEW").length,
    };
  });
  return { quizzes, rows };
}
