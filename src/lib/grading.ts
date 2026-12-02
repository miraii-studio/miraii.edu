/**
 * Logika penilaian (pure, bisa diuji tanpa DB) — PRD 3.2 & edge case #2.
 *  - Pilihan ganda dinilai otomatis.
 *  - Essay dinilai manual; selama ada essay belum dinilai, status = PENDING_REVIEW
 *    dan nilai kuis TIDAK dihitung dalam rata-rata akhir.
 *  - Nilai kuis = persentase poin diperoleh / total poin (0–100).
 */
export type QuestionKind = "MULTIPLE_CHOICE" | "ESSAY";
export type ResultStatus = "PENDING_REVIEW" | "GRADED";

export interface GradeQuestion {
  id: string;
  type: QuestionKind;
  points: number;
  correctOption: number | null;
}

export interface GradeAnswer {
  questionId: string;
  selectedOption: number | null;
  /** nilai essay yang diberikan guru; null = belum dinilai (diabaikan untuk MC) */
  score: number | null;
}

export function scoreMultipleChoice(q: GradeQuestion, selected: number | null): number {
  return selected !== null && q.correctOption !== null && selected === q.correctOption ? q.points : 0;
}

export interface SubmissionResult {
  status: ResultStatus;
  earned: number;
  total: number;
  pendingEssay: number;
  /** persentase 0–100; null jika masih PENDING_REVIEW */
  score: number | null;
}

export function computeSubmission(questions: GradeQuestion[], answers: GradeAnswer[]): SubmissionResult {
  const byQ = new Map(answers.map((a) => [a.questionId, a]));
  let earned = 0;
  let total = 0;
  let pendingEssay = 0;

  for (const q of questions) {
    total += q.points;
    const a = byQ.get(q.id);
    if (q.type === "MULTIPLE_CHOICE") {
      earned += scoreMultipleChoice(q, a?.selectedOption ?? null);
    } else if (a && a.score !== null) {
      earned += Math.min(Math.max(a.score, 0), q.points);
    } else {
      pendingEssay++;
    }
  }

  if (pendingEssay > 0) return { status: "PENDING_REVIEW", earned, total, pendingEssay, score: null };
  const score = total > 0 ? Math.round((earned / total) * 10000) / 100 : 0;
  return { status: "GRADED", earned, total, pendingEssay: 0, score };
}

export interface QuizOutcome {
  status: "IN_PROGRESS" | "PENDING_REVIEW" | "GRADED";
  score: number | null;
}

/** Rata-rata nilai akhir: hanya kuis berstatus GRADED. Null bila belum ada. */
export function averageScore(outcomes: (QuizOutcome | undefined)[]): { average: number | null; counted: number } {
  const graded = outcomes.filter((o): o is QuizOutcome => !!o && o.status === "GRADED" && o.score !== null);
  if (graded.length === 0) return { average: null, counted: 0 };
  const sum = graded.reduce((n, o) => n + (o.score as number), 0);
  return { average: Math.round((sum / graded.length) * 100) / 100, counted: graded.length };
}

/** Cegah CSV/formula injection saat dibuka di Excel/Sheets. */
export function csvCell(value: string | number | null | undefined): string {
  let s = value == null ? "" : String(value);
  if (/^[=+\-@\t\r]/.test(s) && Number.isNaN(Number(s))) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}
