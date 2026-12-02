import Link from "next/link";
import { prisma } from "@/lib/prisma";
import { formatBytes } from "@/lib/limits";
import { Badge, Field } from "@/components/ui/badges";
import { ActionForm, SubmitButton } from "@/components/ui/action-form";
import { GameFrame } from "@/components/game/game-frame";
import { MoveButtons } from "@/components/teacher/move-buttons";
import {
  createGameSlotAction,
  createMaterialAction,
  createModuleAction,
  deleteItemAction,
  deleteModuleAction,
  moveItemAction,
  moveModuleAction,
  renameModuleAction,
  updateGameSlotAction,
  updateMaterialAction,
} from "@/app/actions/modules";

type Module = Awaited<ReturnType<typeof loadModules>>[number];
type Item = Module["items"][number];

async function loadModules(subjectId: string) {
  return prisma.module.findMany({
    where: { subjectId },
    orderBy: { orderIndex: "asc" },
    include: {
      items: { orderBy: { orderIndex: "asc" } },
      quiz: { select: { id: true, _count: { select: { questions: true } } } },
    },
  });
}

function MaterialFields({ item }: { item?: Item }) {
  return (
    <div className="grid gap-3">
      <Field label="Judul topik">
        <input name="title" required minLength={2} defaultValue={item?.title} className="input" />
      </Field>
      <Field label="Deskripsi">
        <textarea name="description" rows={2} defaultValue={item?.description ?? ""} className="input" />
      </Field>
      <Field label={item ? "Ganti file PDF/PPT (opsional)" : "File PDF/PPT (maks. 10 MB)"} hint="Format: .pdf, .ppt, .pptx">
        <input name="file" type="file" accept=".pdf,.ppt,.pptx" required={!item} className="input" />
      </Field>
      <Field label="Video (opsional)" hint="Link YouTube (Unlisted) atau Google Drive. Disimpan sebagai embed, tanpa memakai storage.">
        <input name="videoEmbedUrl" type="url" defaultValue={item?.videoEmbedUrl ?? ""} placeholder="https://youtu.be/…" className="input" />
      </Field>
    </div>
  );
}

function GameFields({ item }: { item?: Item }) {
  return (
    <div className="grid gap-3">
      <Field label="Judul game">
        <input name="title" required minLength={2} defaultValue={item?.title} className="input" />
      </Field>
      <Field label="Tujuan pembelajaran">
        <textarea name="learningGoal" required rows={2} defaultValue={item?.learningGoal ?? ""} className="input" />
      </Field>
      <Field label="Konsep kunci">
        <textarea name="keyConcepts" required rows={2} defaultValue={item?.keyConcepts ?? ""} className="input" />
      </Field>
      <Field label="Preferensi tema (opsional)">
        <input name="themePreference" defaultValue={item?.themePreference ?? ""} placeholder="mis. petualangan luar angkasa" className="input" />
      </Field>
    </div>
  );
}

function ItemRow({ item, canWrite }: { item: Item; canWrite: boolean }) {
  const isMaterial = item.type === "MATERIAL";
  return (
    <li className="rounded-lg border border-slate-200 p-3">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-start gap-2">
          <span className="mt-0.5 text-lg">{isMaterial ? "📄" : "🎮"}</span>
          <div>
            <div className="font-medium">{item.title}</div>
            {isMaterial ? (
              <div className="text-xs text-slate-500">
                {item.filePath ? (
                  <a href={`/api/files/material/${item.id}`} target="_blank" className="text-primary-700 hover:underline">
                    {item.fileName ?? "file"} ({formatBytes(item.fileSizeBytes ?? 0)})
                  </a>
                ) : (
                  <span className="text-amber-700">file telah dibersihkan</span>
                )}
                {item.videoEmbedUrl && " · + video"}
              </div>
            ) : (
              <div className="mt-1"><Badge value={item.gameStatus ?? "IN_DEVELOPMENT"} /></div>
            )}
          </div>
        </div>
        {canWrite && (
          <div className="flex items-center gap-2">
            <MoveButtons action={moveItemAction} idName="itemId" id={item.id} />
            <ActionForm action={deleteItemAction} confirm="Hapus item ini?" resetOnSuccess={false}>
              <input type="hidden" name="itemId" value={item.id} />
              <SubmitButton className="btn-danger">Hapus</SubmitButton>
            </ActionForm>
          </div>
        )}
      </div>

      {isMaterial && item.videoEmbedUrl && (
        <div className="mt-3 aspect-video max-w-md overflow-hidden rounded-lg bg-black">
          <iframe src={item.videoEmbedUrl} title={item.title} className="h-full w-full" loading="lazy" allowFullScreen referrerPolicy="no-referrer" />
        </div>
      )}
      {!isMaterial && item.gameStatus === "PUBLISHED" && item.webglUrl && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm text-primary-700">Lihat game</summary>
          <div className="mt-2 max-w-2xl"><GameFrame url={item.webglUrl} title={item.title} /></div>
        </details>
      )}

      {canWrite && (
        <details className="mt-2">
          <summary className="cursor-pointer text-sm text-slate-500">Edit</summary>
          <div className="mt-3">
            {isMaterial ? (
              <ActionForm action={updateMaterialAction} upload={{ field: "file", kind: "material" }} resetOnSuccess={false}>
                <input type="hidden" name="itemId" value={item.id} />
                <MaterialFields item={item} />
                <div className="mt-3"><SubmitButton>Simpan</SubmitButton></div>
              </ActionForm>
            ) : (
              <ActionForm action={updateGameSlotAction} resetOnSuccess={false}>
                <input type="hidden" name="itemId" value={item.id} />
                <GameFields item={item} />
                <div className="mt-3"><SubmitButton>Simpan brief</SubmitButton></div>
              </ActionForm>
            )}
          </div>
        </details>
      )}
    </li>
  );
}

export async function ModuleBuilder({ subjectId, canWrite }: { subjectId: string; canWrite: boolean }) {
  const modules = await loadModules(subjectId);

  return (
    <div className="space-y-6">
      {canWrite && (
        <ActionForm action={createModuleAction} className="card flex flex-wrap items-end gap-3">
          <input type="hidden" name="subjectId" value={subjectId} />
          <div className="min-w-64 flex-1">
            <Field label="Modul baru">
              <input name="title" required minLength={2} placeholder="mis. Bab 1 — Sistem Pencernaan" className="input" />
            </Field>
          </div>
          <SubmitButton>+ Tambah modul</SubmitButton>
        </ActionForm>
      )}

      {modules.map((m) => (
        <section key={m.id} className="card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-lg font-semibold text-slate-900">{m.title}</h3>
            {canWrite && (
              <div className="flex items-center gap-2">
                <MoveButtons action={moveModuleAction} idName="moduleId" id={m.id} />
                <ActionForm action={deleteModuleAction} confirm="Hapus modul beserta semua materi, game, kuis, dan nilai di dalamnya?" resetOnSuccess={false}>
                  <input type="hidden" name="moduleId" value={m.id} />
                  <SubmitButton className="btn-danger">Hapus modul</SubmitButton>
                </ActionForm>
              </div>
            )}
          </div>

          {canWrite && (
            <details>
              <summary className="cursor-pointer text-sm text-slate-500">Ubah judul modul</summary>
              <ActionForm action={renameModuleAction} className="mt-2 flex gap-2" resetOnSuccess={false}>
                <input type="hidden" name="moduleId" value={m.id} />
                <input name="title" required defaultValue={m.title} className="input max-w-sm" />
                <SubmitButton className="btn-secondary">Simpan</SubmitButton>
              </ActionForm>
            </details>
          )}

          <ul className="space-y-3">
            {m.items.map((it) => <ItemRow key={it.id} item={it} canWrite={canWrite} />)}
            {m.items.length === 0 && <li className="text-sm text-slate-400">Belum ada materi atau game di modul ini.</li>}
          </ul>

          {canWrite && (
            <div className="grid gap-3 md:grid-cols-2">
              <details className="rounded-lg border border-dashed border-slate-300 p-3">
                <summary className="cursor-pointer text-sm font-medium text-primary-700">+ Tambah materi</summary>
                <ActionForm action={createMaterialAction} upload={{ field: "file", kind: "material" }} className="mt-3">
                  <input type="hidden" name="moduleId" value={m.id} />
                  <MaterialFields />
                  <div className="mt-3"><SubmitButton pendingText="Mengunggah…">Simpan materi</SubmitButton></div>
                </ActionForm>
              </details>
              <details className="rounded-lg border border-dashed border-slate-300 p-3">
                <summary className="cursor-pointer text-sm font-medium text-primary-700">+ Tambah slot game</summary>
                <ActionForm action={createGameSlotAction} className="mt-3">
                  <input type="hidden" name="moduleId" value={m.id} />
                  <GameFields />
                  <div className="mt-3"><SubmitButton>Buat slot game</SubmitButton></div>
                </ActionForm>
              </details>
            </div>
          )}

          <div className="flex items-center justify-between border-t pt-3 text-sm">
            <span className="text-slate-500">
              Quiz Assessment: {m.quiz ? `${m.quiz._count.questions} soal` : "belum dibuat"}
            </span>
            <Link href={`/teacher/subjects/${subjectId}/modules/${m.id}/quiz`} className="btn-secondary">
              {m.quiz ? "Kelola kuis" : "Buat kuis"}
            </Link>
          </div>
        </section>
      ))}
      {modules.length === 0 && <p className="text-center text-sm text-slate-400">Belum ada modul. Mulai dengan menambah modul pertama.</p>}
    </div>
  );
}
