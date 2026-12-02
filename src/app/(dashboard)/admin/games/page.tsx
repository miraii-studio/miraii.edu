import { GamePanel } from "@/components/game/game-panel";

export const metadata = { title: "Admin · Game WebGL" };
export const dynamic = "force-dynamic";

export default function AdminGamesPage() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Game WebGL</h1>
        <p className="text-sm text-slate-500">Input atau override URL game dan publish untuk semua sekolah.</p>
      </div>
      <GamePanel role="SUPER_ADMIN" />
    </div>
  );
}
