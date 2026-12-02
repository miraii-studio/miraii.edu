import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { pageSubject } from "@/lib/subject-access";
import { Badge } from "@/components/ui/badges";
import { fmtScore } from "@/lib/format";

export const dynamic = "force-dynamic";

export default async function GradingListPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  await pageSubject(id, ["TEACHER"]);
  const submissions = await prisma.submission.findMany({
    where: { status: { in: ["PENDING_REVIEW", "GRADED"] }, quiz: { module: { subjectId: id }, questions: { some: { type: "ESSAY" } } } },
    orderBy: [{ status: "asc" }, { submittedAt: "asc" }],
    include: { student: { select: { name: true, email: true } }, quiz: { select: { title: true } } },
  });
  const pending = submissions.filter((s) => s.status === "PENDING_REVIEW");
  const done = submissions.filter((s) => s.status === "GRADED");

  const table = (rows: typeof submissions, empty: string) => (
    <div className="card overflow-x-auto p-0">
      <table className="w-full text-left text-sm">
        <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
          <tr><th className="px-4 py-3">Siswa</th><th className="px-4 py-3">Kuis</th><th className="px-4 py-3">Status</th><th className="px-4 py-3">Nilai</th><th className="px-4 py-3" /></tr>
        </thead>
        <tbody>
          {rows.map((s) => (
            <tr key={s.id} className="border-b last:border-0">
              <td className="px-4 py-3"><div className="font-medium">{s.student.name}</div><div className="text-xs text-slate-400">{s.student.email}</div></td>
              <td className="px-4 py-3">{s.quiz.title}</td>
              <td className="px-4 py-3"><Badge value={s.status} /></td>
              <td className="px-4 py-3">{fmtScore(s.score)}</td>
              <td className="px-4 py-3 text-right"><Link href={`/teacher/subjects/${id}/grading/${s.id}`} className="btn-secondary">{s.status === "PENDING_REVIEW" ? "Nilai" : "Tinjau"}</Link></td>
            </tr>
          ))}
          {rows.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-slate-400">{empty}</td></tr>}
        </tbody>
      </table>
    </div>
  );

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/teacher/subjects/${id}`} className="text-sm text-primary-700 hover:underline">← Kembali ke mata pelajaran</Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Penilaian Essay</h1>
        <p className="text-sm text-slate-500">Kuis dengan essay belum dihitung dalam rata-rata nilai akhir sampai seluruh essay dinilai.</p>
      </div>
      <section className="space-y-2"><h2 className="font-semibold">Menunggu penilaian ({pending.length})</h2>{table(pending, "Tidak ada yang menunggu penilaian.")}</section>
      <section className="space-y-2"><h2 className="font-semibold">Sudah dinilai ({done.length})</h2>{table(done, "Belum ada.")}</section>
    </div>
  );
}
