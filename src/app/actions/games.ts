"use server";

import { revalidatePath } from "next/cache";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";
import { run, str, UserError, type FormState } from "@/lib/action";
import { computeContractStatus, getContractAccess } from "@/lib/contract";
import { validateWebglUrl, webglAllowedHosts } from "@/lib/embed";

/** Admin & Game Dev: pastikan slot game ada dan kontrak sekolah mengizinkan tulis. */
async function gameCtx(itemId: string) {
  const session = await getSession();
  if (!session || (session.role !== "SUPER_ADMIN" && session.role !== "GAME_DEV"))
    throw new UserError("Hanya Admin atau Game Developer yang dapat mengelola game.");
  const item = await prisma.moduleItem.findUnique({
    where: { id: itemId },
    include: { module: { include: { subject: { include: { school: true } } } } },
  });
  if (!item || item.type !== "GAME_SLOT") throw new UserError("Slot game tidak ditemukan.");
  const school = item.module.subject.school;
  const access = getContractAccess(session.role, computeContractStatus(school.contractEnd), school.isSuspended);
  if (!access.allowed || !access.canWrite) throw new UserError(access.reason ?? "Akses tulis ditolak.");
  return { session, item };
}

function refresh(subjectId: string) {
  revalidatePath("/dev");
  revalidatePath("/admin/games");
  revalidatePath(`/teacher/subjects/${subjectId}`);
}

export async function saveWebglUrlAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { item } = await gameCtx(str(fd, "itemId"));
    const v = validateWebglUrl(str(fd, "webglUrl"), webglAllowedHosts());
    if (!v.ok) throw new UserError(v.error);
    await prisma.moduleItem.update({ where: { id: item.id }, data: { webglUrl: v.url } });
    refresh(item.module.subjectId);
    return { ok: "URL game disimpan. Uji lewat pratinjau sebelum publish." };
  });
}

export async function setGameStatusAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { item } = await gameCtx(str(fd, "itemId"));
    const status = str(fd, "status");
    if (status !== "PUBLISHED" && status !== "IN_DEVELOPMENT") throw new UserError("Status tidak valid.");
    if (status === "PUBLISHED") {
      if (!item.webglUrl) throw new UserError("Isi dan simpan URL game terlebih dahulu.");
      const v = validateWebglUrl(item.webglUrl, webglAllowedHosts());
      if (!v.ok) throw new UserError(v.error);
    }
    await prisma.moduleItem.update({ where: { id: item.id }, data: { gameStatus: status } });
    refresh(item.module.subjectId);
    return { ok: status === "PUBLISHED" ? "Game dipublish. Siswa dapat memainkannya di Learning Mode." : "Game dikembalikan ke Dalam Pengembangan." };
  });
}
