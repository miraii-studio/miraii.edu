"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";
import { run, UserError, type FormState } from "@/lib/action";
import { computeContractStatus } from "@/lib/contract";
import { generateSchoolCode } from "@/lib/codes";
import { parseDateEnd, parseDateStart } from "@/lib/format";
import { collectSubjectFiles, deleteStoredFiles } from "@/lib/storage/usage";

async function requireAdmin() {
  const s = await getSession();
  if (!s || s.role !== "SUPER_ADMIN") throw new UserError("Hanya Super Admin yang dapat melakukan ini.");
  return s;
}

const dateStr = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid");
const schoolFields = z.object({
  name: z.string().trim().min(3, "Nama sekolah minimal 3 karakter").max(120),
  maxSubjects: z.coerce.number().int().min(1, "Kuota mapel minimal 1").max(1000),
  maxStorageMb: z.coerce.number().int().min(10, "Storage minimal 10 MB").max(100000),
  contractStart: dateStr,
  contractEnd: dateStr,
});

function parseSchool(fd: FormData) {
  const p = schoolFields.safeParse(Object.fromEntries(fd));
  if (!p.success) throw new UserError(p.error.issues[0].message);
  const start = parseDateStart(p.data.contractStart);
  const end = parseDateEnd(p.data.contractEnd);
  if (end <= start) throw new UserError("Tanggal berakhir harus setelah tanggal mulai.");
  return { name: p.data.name, maxSubjects: p.data.maxSubjects, maxStorageMb: p.data.maxStorageMb, contractStart: start, contractEnd: end };
}

function statusData(contractEnd: Date) {
  const status = computeContractStatus(contractEnd);
  return { status, deletedAt: status === "EXPIRED" ? new Date() : null };
}

export async function createSchoolAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    await requireAdmin();
    const data = parseSchool(fd);
    for (let i = 0; i < 5; i++) {
      const schoolCode = generateSchoolCode();
      if (await prisma.school.findUnique({ where: { schoolCode }, select: { id: true } })) continue;
      await prisma.school.create({ data: { ...data, schoolCode, ...statusData(data.contractEnd) } });
      revalidatePath("/admin");
      return { ok: `Sekolah dibuat dengan kode ${schoolCode}.` };
    }
    throw new UserError("Gagal membuat kode sekolah unik. Coba lagi.");
  });
}

export async function updateSchoolAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    await requireAdmin();
    const id = String(fd.get("id") ?? "");
    const data = parseSchool(fd);
    const school = await prisma.school.findUnique({ where: { id }, select: { id: true } });
    if (!school) throw new UserError("Sekolah tidak ditemukan.");
    const used = await prisma.school.findUnique({ where: { id }, select: { usedStorageMb: true } });
    if (used && data.maxStorageMb < used.usedStorageMb)
      throw new UserError(`Batas storage tidak boleh di bawah pemakaian saat ini (${used.usedStorageMb.toFixed(1)} MB).`);
    await prisma.school.update({ where: { id }, data: { ...data, ...statusData(data.contractEnd) } });
    revalidatePath("/admin");
    revalidatePath(`/admin/schools/${id}`);
    return { ok: "Perubahan disimpan." };
  });
}

/** Perpanjang kontrak: set contract_end baru; status kembali ACTIVE bila tanggal di masa depan. */
export async function renewSchoolAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    await requireAdmin();
    const id = String(fd.get("id") ?? "");
    const end = dateStr.safeParse(fd.get("contractEnd"));
    if (!end.success) throw new UserError("Tanggal tidak valid.");
    const contractEnd = parseDateEnd(end.data);
    const school = await prisma.school.findUnique({ where: { id }, select: { contractStart: true } });
    if (!school) throw new UserError("Sekolah tidak ditemukan.");
    if (contractEnd <= school.contractStart) throw new UserError("Tanggal berakhir harus setelah tanggal mulai kontrak.");
    const sd = statusData(contractEnd);
    await prisma.school.update({ where: { id }, data: { contractEnd, ...sd } });
    revalidatePath("/admin");
    revalidatePath(`/admin/schools/${id}`);
    return { ok: sd.status === "ACTIVE" ? "Kontrak diperpanjang. Status kembali ACTIVE." : `Kontrak diperbarui, status: ${sd.status}.` };
  });
}

export async function setSuspendedAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    await requireAdmin();
    const id = String(fd.get("id") ?? "");
    const suspended = fd.get("suspended") === "true";
    await prisma.school.update({ where: { id }, data: { isSuspended: suspended } });
    revalidatePath("/admin");
    revalidatePath(`/admin/schools/${id}`);
    return { ok: suspended ? "Sekolah ditangguhkan." : "Suspend dicabut." };
  });
}

/** Hapus sekolah hanya bila belum punya mapel (hindari kehilangan data nilai). */
export async function deleteSchoolAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    await requireAdmin();
    const id = String(fd.get("id") ?? "");
    const school = await prisma.school.findUnique({
      where: { id },
      select: { _count: { select: { subjects: true, teachers: true } } },
    });
    if (!school) throw new UserError("Sekolah tidak ditemukan.");
    if (school._count.subjects > 0) throw new UserError("Tidak dapat menghapus: sekolah masih memiliki mata pelajaran.");
    await prisma.$transaction([
      prisma.user.updateMany({ where: { schoolId: id }, data: { schoolId: null } }),
      prisma.school.delete({ where: { id } }),
    ]);
    revalidatePath("/admin");
    redirect("/admin");
  });
}

/** Admin: hapus mapel mana pun (moderasi), termasuk file & enrollment. */
export async function adminDeleteSubjectAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    await requireAdmin();
    const id = String(fd.get("id") ?? "");
    const subject = await prisma.subject.findUnique({ where: { id }, select: { schoolId: true } });
    if (!subject) throw new UserError("Mapel tidak ditemukan.");
    const files = await collectSubjectFiles([id]);
    await prisma.$transaction([
      prisma.enrollment.deleteMany({ where: { subjectId: id } }),
      prisma.subject.delete({ where: { id } }),
    ]);
    await deleteStoredFiles(subject.schoolId, files);
    revalidatePath("/admin/subjects");
    return { ok: "Mapel dihapus." };
  });
}
