import { prisma } from "@/lib/prisma";
import type { Role } from "@/lib/auth/rbac";
import { accessFor } from "@/lib/file-access";
import { Badge, Field } from "@/components/ui/badges";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { GameFrame } from "@/components/game/game-frame";
import { saveWebglUrlAction, setGameStatusAction } from "@/app/actions/games";

/** Antrean pesanan game + input/publish webglUrl (dipakai di /dev dan /admin/games). */
export async function GamePanel({ role }: { role: Role }) {
  const slots = await prisma.moduleItem.findMany({
    where: { type: "GAME_SLOT", module: { subject: { school: { deletedAt: null } } } },
    orderBy: { createdAt: "asc" },
    include: { module: { include: { subject: { include: { school: true, teacher: { select: { name: true } } } } } } },
  });
  const materials = await prisma.moduleItem.findMany({
    where: { type: "MATERIAL", filePath: { not: null }, moduleId: { in: [...new Set(slots.map((s) => s.moduleId))] } },
    select: { id: true, moduleId: true, title: true, fileName: true },
  });

  const queue = slots.filter((s) => s.gameStatus !== "PUBLISHED");
  const published = slots.filter((s) => s.gameStatus === "PUBLISHED");

  const renderSlot = (s: (typeof slots)[number]) => {
    const school = s.module.subject.school;
    const canWrite = accessFor(role, school).canWrite;
    const refs = materials.filter((m) => m.moduleId === s.moduleId);
    return (
      <div key={s.id} className="card space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <div className="font-semibold text-slate-900">{s.title}</div>
            <div className="text-xs text-slate-500">
              {school.name} · {s.module.subject.title} · Modul “{s.module.title}” · Guru: {s.module.subject.teacher.name}
            </div>
          </div>
          <Badge value={s.gameStatus ?? "IN_DEVELOPMENT"} />
        </div>

        <dl className="grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-xs font-semibold uppercase text-slate-400">Tujuan pembelajaran</dt><dd className="whitespace-pre-wrap">{s.learningGoal}</dd></div>
          <div><dt className="text-xs font-semibold uppercase text-slate-400">Konsep kunci</dt><dd className="whitespace-pre-wrap">{s.keyConcepts}</dd></div>
          <div><dt className="text-xs font-semibold uppercase text-slate-400">Preferensi tema</dt><dd className="whitespace-pre-wrap">{s.themePreference || "–"}</dd></div>
        </dl>

        <div className="text-sm">
          <span className="text-xs font-semibold uppercase text-slate-400">Materi referensi guru: </span>
          {refs.length === 0 ? <span className="text-slate-400">belum ada file</span> : refs.map((m) => (
            <a key={m.id} href={`/api/files/material/${m.id}`} target="_blank" className="mr-3 text-primary-700 hover:underline">
              ⬇ {m.fileName ?? m.title}
            </a>
          ))}
        </div>

        {canWrite ? (
          <ActionForm action={saveWebglUrlAction} className="flex flex-wrap items-end gap-3" resetOnSuccess={false}>
            <input type="hidden" name="itemId" value={s.id} />
            <div className="min-w-64 flex-1">
              <Field label="webgl_url" hint="Contoh: https://game-pencernaan.vercel.app (wajib https)">
                <input name="webglUrl" type="url" required defaultValue={s.webglUrl ?? ""} placeholder="https://…" className="input" />
              </Field>
            </div>
            <SubmitButton className="btn-secondary">Simpan URL</SubmitButton>
          </ActionForm>
        ) : (
          <p className="text-sm text-amber-700">Mode hanya-baca (kontrak sekolah tidak aktif).</p>
        )}

        {s.webglUrl && (
          <details>
            <summary className="cursor-pointer text-sm font-medium text-primary-700">Pratinjau game</summary>
            <div className="mt-3"><GameFrame url={s.webglUrl} title={s.title} /></div>
          </details>
        )}

        {canWrite && s.webglUrl && (
          <ActionForm action={setGameStatusAction} resetOnSuccess={false}>
            <input type="hidden" name="itemId" value={s.id} />
            <input type="hidden" name="status" value={s.gameStatus === "PUBLISHED" ? "IN_DEVELOPMENT" : "PUBLISHED"} />
            <SubmitButton className={s.gameStatus === "PUBLISHED" ? "btn-secondary" : "btn-primary"}>
              {s.gameStatus === "PUBLISHED" ? "Tarik dari publish" : "Publish game"}
            </SubmitButton>
          </ActionForm>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-8">
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Antrean pesanan ({queue.length})</h2>
        {queue.map(renderSlot)}
        {queue.length === 0 && <p className="text-sm text-slate-400">Tidak ada game dalam pengembangan.</p>}
      </section>
      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Sudah dipublish ({published.length})</h2>
        {published.map(renderSlot)}
        {published.length === 0 && <p className="text-sm text-slate-400">Belum ada game yang dipublish.</p>}
      </section>
    </div>
  );
}
