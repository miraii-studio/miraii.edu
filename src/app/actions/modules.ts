"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import type { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { run, str, UserError, type FormState } from "@/lib/action";
import { getSubjectCtx } from "@/lib/subject-access";
import { normalizeVideoEmbedUrl } from "@/lib/embed";
import { validateUpload } from "@/lib/limits";
import { pathBelongsTo, removeObjects, statObject } from "@/lib/storage";
import { adjustUsage, assertStorageQuota, deleteStoredFiles } from "@/lib/storage/usage";

const title = (label: string) => z.string().trim().min(2, `${label} minimal 2 karakter`).max(150);

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const r = schema.safeParse(value);
  if (!r.success) throw new UserError(r.error.issues[0].message);
  return r.data;
}

/** Ambil modul + pastikan guru pemilik & kontrak mengizinkan tulis. */
async function moduleCtx(moduleId: string) {
  const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { id: true, subjectId: true } });
  if (!mod) throw new UserError("Modul tidak ditemukan.");
  const ctx = await getSubjectCtx(mod.subjectId, ["TEACHER"], true);
  return { mod, ...ctx };
}

async function itemCtx(itemId: string) {
  const item = await prisma.moduleItem.findUnique({
    where: { id: itemId },
    include: { module: { select: { id: true, subjectId: true } } },
  });
  if (!item) throw new UserError("Item tidak ditemukan.");
  const ctx = await getSubjectCtx(item.module.subjectId, ["TEACHER"], true);
  return { item, ...ctx };
}

function touch(subjectId: string) {
  revalidatePath(`/teacher/subjects/${subjectId}`);
}

/** Tukar posisi dengan tetangga lalu normalisasi order_index berurutan. */
async function reorder<T extends { id: string }>(list: T[], id: string, dir: string, apply: (id: string, index: number) => Prisma.PrismaPromise<unknown>) {
  const i = list.findIndex((x) => x.id === id);
  const j = dir === "up" ? i - 1 : i + 1;
  if (i < 0 || j < 0 || j >= list.length) return;
  const next = [...list];
  [next[i], next[j]] = [next[j], next[i]];
  await prisma.$transaction(next.map((x, idx) => apply(x.id, idx)));
}

// ---------------------------------------------------------------- Module

export async function createModuleAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const subjectId = str(fd, "subjectId");
    await getSubjectCtx(subjectId, ["TEACHER"], true);
    const t = parse(title("Judul modul"), str(fd, "title"));
    const last = await prisma.module.findFirst({ where: { subjectId }, orderBy: { orderIndex: "desc" }, select: { orderIndex: true } });
    await prisma.module.create({ data: { subjectId, title: t, orderIndex: (last?.orderIndex ?? -1) + 1 } });
    touch(subjectId);
    return { ok: "Modul dibuat." };
  });
}

export async function renameModuleAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { mod } = await moduleCtx(str(fd, "moduleId"));
    await prisma.module.update({ where: { id: mod.id }, data: { title: parse(title("Judul modul"), str(fd, "title")) } });
    touch(mod.subjectId);
    return { ok: "Judul modul diperbarui." };
  });
}

export async function deleteModuleAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { mod, subject } = await moduleCtx(str(fd, "moduleId"));
    const [items, questions] = await Promise.all([
      prisma.moduleItem.findMany({ where: { moduleId: mod.id, filePath: { not: null } }, select: { filePath: true, fileSizeBytes: true } }),
      prisma.question.findMany({ where: { quiz: { moduleId: mod.id }, imagePath: { not: null } }, select: { imagePath: true, imageSizeBytes: true } }),
    ]);
    await prisma.module.delete({ where: { id: mod.id } }); // cascade item, kuis, soal, submission
    await deleteStoredFiles(subject.schoolId, [
      ...items.map((i) => ({ path: i.filePath, size: i.fileSizeBytes })),
      ...questions.map((q) => ({ path: q.imagePath, size: q.imageSizeBytes })),
    ]);
    touch(mod.subjectId);
    return { ok: "Modul dihapus." };
  });
}

export async function moveModuleAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { mod } = await moduleCtx(str(fd, "moduleId"));
    const list = await prisma.module.findMany({ where: { subjectId: mod.subjectId }, orderBy: { orderIndex: "asc" }, select: { id: true } });
    await reorder(list, mod.id, str(fd, "dir"), (id, orderIndex) => prisma.module.update({ where: { id }, data: { orderIndex } }));
    touch(mod.subjectId);
  });
}

// ------------------------------------------------------------- Material

/** Verifikasi file yang sudah diupload klien: milik sekolah ini, ada di storage, ukuran sah. */
async function verifyUploaded(schoolId: string, fd: FormData) {
  const path = str(fd, "filePath");
  if (!path) return null;
  const name = str(fd, "fileName") || "materi";
  if (!pathBelongsTo(path, schoolId, "material")) throw new UserError("File tidak valid.");
  const size = await statObject(path);
  if (size == null) throw new UserError("File belum terunggah. Coba lagi.");
  const invalid = validateUpload("material", name, size);
  if (invalid) {
    await removeObjects([path]);
    throw new UserError(invalid);
  }
  return { path, size, name };
}

function videoField(fd: FormData): string | null {
  const raw = str(fd, "videoEmbedUrl");
  if (!raw) return null;
  const url = normalizeVideoEmbedUrl(raw);
  if (!url) throw new UserError("Video harus berupa link YouTube (Unlisted) atau Google Drive.");
  return url;
}

export async function createMaterialAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { mod, subject } = await moduleCtx(str(fd, "moduleId"));
    const t = parse(title("Judul materi"), str(fd, "title"));
    const description = str(fd, "description").slice(0, 2000) || null;
    const videoEmbedUrl = videoField(fd);
    const file = await verifyUploaded(subject.schoolId, fd);
    if (!file) throw new UserError("Pilih file PDF/PPT materi (maks. 10 MB).");

    try {
      await assertStorageQuota(subject.schoolId, file.size);
    } catch (e) {
      await removeObjects([file.path]);
      throw new UserError(e instanceof Error ? e.message : "Kuota storage penuh.");
    }

    const last = await prisma.moduleItem.findFirst({ where: { moduleId: mod.id }, orderBy: { orderIndex: "desc" }, select: { orderIndex: true } });
    await prisma.moduleItem.create({
      data: {
        moduleId: mod.id,
        type: "MATERIAL",
        title: t,
        description,
        videoEmbedUrl,
        filePath: file.path,
        fileName: file.name,
        fileSizeBytes: file.size,
        orderIndex: (last?.orderIndex ?? -1) + 1,
      },
    });
    await adjustUsage(subject.schoolId, file.size);
    touch(mod.subjectId);
    return { ok: "Materi ditambahkan." };
  });
}

export async function updateMaterialAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { item, subject } = await itemCtx(str(fd, "itemId"));
    if (item.type !== "MATERIAL") throw new UserError("Item bukan materi.");
    const t = parse(title("Judul materi"), str(fd, "title"));
    const description = str(fd, "description").slice(0, 2000) || null;
    const videoEmbedUrl = videoField(fd);
    const file = await verifyUploaded(subject.schoolId, fd);

    const data: Record<string, unknown> = { title: t, description, videoEmbedUrl };
    if (file) {
      const delta = file.size - (item.fileSizeBytes ?? 0);
      if (delta > 0) {
        try {
          await assertStorageQuota(subject.schoolId, delta);
        } catch (e) {
          await removeObjects([file.path]);
          throw new UserError(e instanceof Error ? e.message : "Kuota storage penuh.");
        }
      }
      Object.assign(data, { filePath: file.path, fileName: file.name, fileSizeBytes: file.size });
    }
    await prisma.moduleItem.update({ where: { id: item.id }, data });
    // Edge case #3: file lama dihapus saat diganti.
    if (file) {
      if (item.filePath) await removeObjects([item.filePath]);
      await adjustUsage(subject.schoolId, file.size - (item.fileSizeBytes ?? 0));
    }
    touch(item.module.subjectId);
    return { ok: "Materi diperbarui." };
  });
}

// ------------------------------------------------------------ Game slot

const gameSchema = z.object({
  title: title("Judul game"),
  learningGoal: z.string().trim().min(5, "Tujuan pembelajaran minimal 5 karakter").max(1000),
  keyConcepts: z.string().trim().min(3, "Konsep kunci wajib diisi").max(1000),
  themePreference: z.string().trim().max(500).optional(),
});

export async function createGameSlotAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { mod } = await moduleCtx(str(fd, "moduleId"));
    const g = parse(gameSchema, Object.fromEntries(fd));
    const last = await prisma.moduleItem.findFirst({ where: { moduleId: mod.id }, orderBy: { orderIndex: "desc" }, select: { orderIndex: true } });
    await prisma.moduleItem.create({
      data: {
        moduleId: mod.id,
        type: "GAME_SLOT",
        title: g.title,
        learningGoal: g.learningGoal,
        keyConcepts: g.keyConcepts,
        themePreference: g.themePreference || null,
        gameStatus: "IN_DEVELOPMENT",
        orderIndex: (last?.orderIndex ?? -1) + 1,
      },
    });
    touch(mod.subjectId);
    return { ok: "Slot game dibuat (status: Dalam Pengembangan)." };
  });
}

export async function updateGameSlotAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { item } = await itemCtx(str(fd, "itemId"));
    if (item.type !== "GAME_SLOT") throw new UserError("Item bukan slot game.");
    const g = parse(gameSchema, Object.fromEntries(fd));
    await prisma.moduleItem.update({
      where: { id: item.id },
      data: { title: g.title, learningGoal: g.learningGoal, keyConcepts: g.keyConcepts, themePreference: g.themePreference || null },
    });
    touch(item.module.subjectId);
    return { ok: "Game brief diperbarui." };
  });
}

// ----------------------------------------------------------- Item (umum)

export async function deleteItemAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { item, subject } = await itemCtx(str(fd, "itemId"));
    await prisma.moduleItem.delete({ where: { id: item.id } });
    await deleteStoredFiles(subject.schoolId, [{ path: item.filePath, size: item.fileSizeBytes }]);
    touch(item.module.subjectId);
    return { ok: "Item dihapus." };
  });
}

export async function moveItemAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { item } = await itemCtx(str(fd, "itemId"));
    const list = await prisma.moduleItem.findMany({ where: { moduleId: item.moduleId }, orderBy: { orderIndex: "asc" }, select: { id: true } });
    await reorder(list, item.id, str(fd, "dir"), (id, orderIndex) => prisma.moduleItem.update({ where: { id }, data: { orderIndex } }));
    touch(item.module.subjectId);
  });
}
