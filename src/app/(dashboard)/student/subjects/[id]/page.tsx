import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { pageSubject } from "@/lib/subject-access";
import { Badge } from "@/components/ui/badges";

export const dynamic = "force-dynamic";

export default async function StudentSubjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { session, subject } = await pageSubject(id, ["STUDENT"]);
  const learning = subject.currentMode === "LEARNING_MODE";

  const [modules, submissions] = await Promise.all([
    prisma.module.findMany({
      where: { subjectId: id },
      orderBy: { orderIndex: "asc" },
      include: {
        items: { orderBy: { orderIndex: "asc" } },
        quiz: { select: { id: true, title: true, _count: { select: { questions: true } } } },
      },
    }),
    prisma.submission.findMany({ where: { studentId: session.sub, quiz: { module: { subjectId: id } } } }),
  ]);
  const subByQuiz = new Map(submissions.map((s) => [s.quizId, s]));

  return (
    <div className="space-y-6">
      <div>
        <Link href="/student" className="text-sm text-primary-700 hover:underline">← Kelas saya</Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-slate-900">{subject.title}</h1>
          <Badge value={subject.currentMode} />
        </div>
        <p className="text-sm text-slate-500">Guru: {subject.teacher.name} · {subject.school.name}</p>
        <Link href={`/student/subjects/${id}/grades`} className="mt-2 inline-block text-sm text-primary-700 hover:underline">Lihat nilai saya →</Link>
      </div>

      {learning ? (
        <div className="rounded-lg border border-primary-200 bg-primary-50 px-4 py-3 text-sm text-primary-800">
          📚 Learning Mode — baca materi, tonton video, dan mainkan game. Kuis akan dibuka saat guru mengaktifkan Assessment Mode.
        </div>
      ) : (
        <div className="rounded-lg border border-orange-200 bg-orange-50 px-4 py-3 text-sm text-orange-800">
          📝 Assessment Mode — materi dan game dikunci. Kerjakan kuis di bawah ini.
        </div>
      )}

      {modules.map((m) => {
        const sub = m.quiz ? subByQuiz.get(m.quiz.id) : undefined;
        const canStart = !!m.quiz && m.quiz._count.questions > 0 && !learning && !sub;
        const canContinue = sub?.status === "IN_PROGRESS"; // grace submission (edge case #1)
        return (
          <section key={m.id} className="card space-y-3">
            <h2 className="text-lg font-semibold">{m.title}</h2>

            {learning ? (
              <ul className="space-y-3">
                {m.items.map((it) =>
                  it.type === "MATERIAL" ? (
                    <li key={it.id} className="rounded-lg border border-slate-200 p-3">
                      <div className="font-medium">📄 {it.title}</div>
                      {it.description && <p className="mt-1 whitespace-pre-wrap text-sm text-slate-600">{it.description}</p>}
                      {it.filePath && (
                        <a href={`/api/files/material/${it.id}`} target="_blank" className="mt-2 inline-block text-sm text-primary-700 hover:underline">
                          Buka {it.fileName ?? "materi"}
                        </a>
                      )}
                      {it.videoEmbedUrl && (
                        <div className="mt-3 aspect-video max-w-2xl overflow-hidden rounded-lg bg-black">
                          <iframe src={it.videoEmbedUrl} title={it.title} className="h-full w-full" loading="lazy" allowFullScreen referrerPolicy="no-referrer" />
                        </div>
                      )}
                    </li>
                  ) : (
                    <li key={it.id} className="flex items-center justify-between rounded-lg border border-slate-200 p-3">
                      <div>
                        <div className="font-medium">🎮 {it.title}</div>
                        {it.learningGoal && <p className="text-sm text-slate-500">{it.learningGoal}</p>}
                      </div>
                      {it.gameStatus === "PUBLISHED" && it.webglUrl ? (
                        <Link href={`/student/subjects/${id}/games/${it.id}`} className="btn-primary">Mainkan</Link>
                      ) : (
                        <Badge value="IN_DEVELOPMENT" />
                      )}
                    </li>
                  ),
                )}
                {m.items.length === 0 && <li className="text-sm text-slate-400">Belum ada materi.</li>}
              </ul>
            ) : (
              <p className="text-sm text-slate-400">🔒 {m.items.length} materi/game terkunci selama Assessment Mode.</p>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 border-t pt-3">
              <div className="text-sm">
                <span className="font-medium">Quiz Assessment</span>{" "}
                {!m.quiz || m.quiz._count.questions === 0 ? <span className="text-slate-400">belum tersedia</span> : <span className="text-slate-500">· {m.quiz._count.questions} soal</span>}
                {sub && <span className="ml-2"><Badge value={sub.status} /></span>}
              </div>
              {m.quiz && (canStart || canContinue || sub) ? (
                <Link href={`/student/subjects/${id}/quiz/${m.quiz.id}`} className="btn-primary">
                  {canContinue ? "Lanjutkan kuis" : sub ? "Lihat hasil" : "Mulai kuis"}
                </Link>
              ) : m.quiz && m.quiz._count.questions > 0 ? (
                <span className="text-sm text-slate-400">🔒 Terkunci (Learning Mode)</span>
              ) : null}
            </div>
          </section>
        );
      })}
      {modules.length === 0 && <p className="text-sm text-slate-400">Guru belum menambahkan modul.</p>}
    </div>
  );
}
