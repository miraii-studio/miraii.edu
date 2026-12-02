import Link from "next/link";
import { pageSubject } from "@/lib/subject-access";
import { buildGradebook } from "@/lib/gradebook";
import { fmtScore } from "@/lib/format";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { setScoreVisibleAction } from "@/app/actions/subjects";

export const dynamic = "force-dynamic";

export default async function GradesPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { subject, access } = await pageSubject(id, ["TEACHER"]);
  const { quizzes, rows } = await buildGradebook(id);

  return (
    <div className="space-y-6">
      <div>
        <Link href={`/teacher/subjects/${id}`} className="text-sm text-primary-700 hover:underline">← Kembali ke mata pelajaran</Link>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Rekap Nilai — {subject.title}</h1>
        <p className="text-sm text-slate-500">
          Nilai akhir = rata-rata kuis yang sudah dinilai. Kuis dengan essay belum dinilai (⏳) belum dihitung.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <a href={`/api/export/grades/${id}`} className="btn-primary">Export CSV</a>
        {access.canWrite && (
          <ActionForm action={setScoreVisibleAction} className="flex items-center gap-3" resetOnSuccess={false}>
            <input type="hidden" name="subjectId" value={id} />
            <input type="hidden" name="visible" value={subject.isScoreVisible ? "false" : "true"} />
            <span className="text-sm text-slate-600">Nilai ke siswa: <strong>{subject.isScoreVisible ? "Ditampilkan" : "Disembunyikan"}</strong></span>
            <SubmitButton className="btn-secondary">{subject.isScoreVisible ? "Sembunyikan" : "Tampilkan"}</SubmitButton>
          </ActionForm>
        )}
      </div>

      <div className="card overflow-x-auto p-0">
        <table className="w-full text-left text-sm">
          <thead className="border-b bg-slate-50 text-xs uppercase text-slate-500">
            <tr>
              <th className="px-4 py-3">Siswa</th>
              {quizzes.map((q) => <th key={q.id} className="px-4 py-3">{q.title}</th>)}
              <th className="px-4 py-3">Rata-rata</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.studentId} className="border-b last:border-0">
                <td className="px-4 py-3"><div className="font-medium">{r.name}</div><div className="text-xs text-slate-400">{r.email}</div></td>
                {r.cells.map((c, i) => (
                  <td key={quizzes[i].id} className="px-4 py-3">
                    {!c ? <span className="text-slate-300">–</span> : c.status === "GRADED" ? fmtScore(c.score) : c.status === "PENDING_REVIEW" ? <span title="Menunggu penilaian essay">⏳</span> : <span className="text-sky-600">berjalan</span>}
                  </td>
                ))}
                <td className="px-4 py-3 font-semibold">
                  {fmtScore(r.average)}
                  {r.counted > 0 && <span className="ml-1 text-xs font-normal text-slate-400">({r.counted}/{quizzes.length} kuis)</span>}
                </td>
              </tr>
            ))}
            {rows.length === 0 && <tr><td colSpan={quizzes.length + 2} className="px-4 py-8 text-center text-slate-400">Belum ada siswa terdaftar.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
