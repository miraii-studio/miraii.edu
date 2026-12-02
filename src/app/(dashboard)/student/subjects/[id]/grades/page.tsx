import Link from "next/link";
import { pageSubject } from "@/lib/subject-access";
import { buildGradebook } from "@/lib/gradebook";
import { fmtScore } from "@/lib/format";
import { Badge } from "@/components/ui/badges";

export const dynamic = "force-dynamic";

export default async function StudentGradesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { session, subject } = await pageSubject(id, ["STUDENT"]);

  return (
    <div className="max-w-2xl space-y-4">
      <Link href={`/student/subjects/${id}`} className="text-sm text-primary-700 hover:underline">← {subject.title}</Link>
      <h1 className="text-2xl font-bold text-slate-900">Nilai Saya</h1>
      {!subject.isScoreVisible ? (
        <p className="card text-sm text-slate-600">Guru belum menampilkan nilai untuk mata pelajaran ini.</p>
      ) : (
        <Scores subjectId={id} studentId={session.sub} />
      )}
    </div>
  );
}

async function Scores({ subjectId, studentId }: { subjectId: string; studentId: string }) {
  const { quizzes, rows } = await buildGradebook(subjectId, studentId);
  const me = rows[0];
  if (!me) return null;
  return (
    <div className="card space-y-3">
      <ul className="divide-y text-sm">
        {quizzes.map((q, i) => {
          const c = me.cells[i];
          return (
            <li key={q.id} className="flex items-center justify-between py-2">
              <span>{q.title}</span>
              <span>{!c ? <span className="text-slate-300">belum dikerjakan</span> : c.status === "GRADED" ? <strong>{fmtScore(c.score)}</strong> : <Badge value={c.status} />}</span>
            </li>
          );
        })}
        {quizzes.length === 0 && <li className="py-2 text-slate-400">Belum ada kuis.</li>}
      </ul>
      <div className="flex items-center justify-between border-t pt-3">
        <span className="font-semibold">Rata-rata nilai akhir</span>
        <span className="text-2xl font-bold text-primary-700">{fmtScore(me.average)}</span>
      </div>
    </div>
  );
}
