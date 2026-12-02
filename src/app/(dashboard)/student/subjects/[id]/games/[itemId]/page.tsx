import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { pageSubject } from "@/lib/subject-access";
import { GameFrame } from "@/components/game/game-frame";

export const dynamic = "force-dynamic";

export default async function PlayGamePage({ params }: { params: Promise<{ id: string; itemId: string }> }) {
  const { id, itemId } = await params;
  const { subject } = await pageSubject(id, ["STUDENT"]);
  // Game hanya dapat dimainkan saat Learning Mode.
  if (subject.currentMode !== "LEARNING_MODE") redirect(`/student/subjects/${id}`);

  const item = await prisma.moduleItem.findFirst({
    where: { id: itemId, type: "GAME_SLOT", gameStatus: "PUBLISHED", module: { subjectId: id } },
  });
  if (!item?.webglUrl) notFound();

  return (
    <div className="space-y-4">
      <Link href={`/student/subjects/${id}`} className="text-sm text-primary-700 hover:underline">← {subject.title}</Link>
      <h1 className="text-2xl font-bold text-slate-900">🎮 {item.title}</h1>
      {item.learningGoal && <p className="text-sm text-slate-500">Tujuan: {item.learningGoal}</p>}
      <div className="max-w-4xl">
        <GameFrame url={item.webglUrl} title={item.title} />
      </div>
      <p className="text-xs text-slate-400">Game ini untuk eksplorasi dan pemahaman konsep, tidak memengaruhi nilai rapor.</p>
    </div>
  );
}
