import { GamePanel } from "@/components/game/game-panel";

export const metadata = { title: "Game Developer" };
export const dynamic = "force-dynamic";

export default function DevPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Antrean Game</h1>
        <p className="text-sm text-slate-500">
          Baca Game Brief, unduh materi referensi, tempel URL hasil deploy Unity WebGL, uji lewat pratinjau, lalu publish.
        </p>
      </div>
      <GamePanel role="GAME_DEV" />
    </div>
  );
}
