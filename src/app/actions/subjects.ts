"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";
import { getContractContext } from "@/lib/auth/guards";
import { getContractAccess } from "@/lib/contract";
import { syncSchoolStatus } from "@/lib/contract-sync";
import { generateSubjectCode } from "@/lib/codes";
import { run, str, UserError, type FormState } from "@/lib/action";
import { getSubjectCtx } from "@/lib/subject-access";
import { collectSubjectFiles, deleteStoredFiles } from "@/lib/storage/usage";
import type { SchoolStatusType } from "@/lib/auth/rbac";

export async function createSubjectAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const session = await getSession();
    if (!session || session.role !== "TEACHER") throw new UserError("Hanya guru yang dapat membuat mata pelajaran.");

    const title = z.string().trim().min(3, "Judul minimal 3 karakter").max(100).safeParse(str(fd, "title"));
    if (!title.success) throw new UserError(title.error.issues[0].message);

    const ctx = await getContractContext(session.sub, "TEACHER");
    if (!ctx.access.allowed || !ctx.access.canWrite) throw new UserError(ctx.access.reason ?? "Akses tulis ditolak.");

    const teacher = await prisma.user.findUnique({ where: { id: session.sub }, include: { school: true } });
    if (!teacher?.school) throw new UserError("Anda belum terdaftar di sekolah mana pun.");
    const school = teacher.school;

    // Edge case #4: kuota mapel penuh -> tolak dengan pesan jelas.
    const count = await prisma.subject.count({ where: { schoolId: school.id } });
    if (count >= school.maxSubjects)
      throw new UserError(
        `Kuota mata pelajaran sekolah sudah penuh (${count}/${school.maxSubjects}). Hubungi admin Miraii Edu untuk menambah kuota.`,
      );

    for (let i = 0; i < 5; i++) {
      const subjectCode = generateSubjectCode(title.data);
      if (await prisma.subject.findUnique({ where: { subjectCode }, select: { id: true } })) continue;
      await prisma.subject.create({ data: { schoolId: school.id, teacherId: session.sub, title: title.data, subjectCode } });
      revalidatePath("/teacher");
      return { ok: `Mata pelajaran dibuat. Kode untuk siswa: ${subjectCode}` };
    }
    throw new UserError("Gagal membuat kode unik. Coba lagi.");
  });
}

export async function deleteSubjectAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = str(fd, "subjectId");
    const { subject } = await getSubjectCtx(id, ["TEACHER"], true);
    const files = await collectSubjectFiles([id]);
    await prisma.$transaction([
      prisma.enrollment.deleteMany({ where: { subjectId: id } }),
      prisma.subject.delete({ where: { id } }),
    ]);
    await deleteStoredFiles(subject.schoolId, files); // orphan cleanup
    revalidatePath("/teacher");
    return { ok: "Mata pelajaran dihapus." };
  });
}

export async function joinSubjectAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const session = await getSession();
    if (!session || session.role !== "STUDENT") throw new UserError("Hanya siswa yang dapat bergabung ke mata pelajaran.");

    const code = str(fd, "subjectCode").toUpperCase();
    if (!code) throw new UserError("Masukkan kode mata pelajaran.");
    const subject = await prisma.subject.findUnique({ where: { subjectCode: code }, include: { school: true } });
    if (!subject) throw new UserError("Kode mata pelajaran tidak ditemukan.");

    const school = await syncSchoolStatus(subject.school);
    const access = getContractAccess("STUDENT", school.status as SchoolStatusType, school.isSuspended);
    if (!access.allowed) throw new UserError("Kelas ini tidak dapat diikuti karena kontrak sekolah tidak aktif.");

    const existing = await prisma.enrollment.findUnique({
      where: { studentId_subjectId: { studentId: session.sub, subjectId: subject.id } },
    });
    if (existing) throw new UserError("Anda sudah bergabung di mata pelajaran ini.");

    await prisma.enrollment.create({ data: { studentId: session.sub, subjectId: subject.id } });
    revalidatePath("/student");
    return { ok: `Berhasil bergabung ke ${subject.title}.` };
  });
}

/** Classroom Mode Switcher (PRD 3.2). Siswa yang sudah IN_PROGRESS tetap boleh menyelesaikan (edge case #1). */
export async function setModeAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = str(fd, "subjectId");
    const mode = str(fd, "mode");
    if (mode !== "LEARNING_MODE" && mode !== "ASSESSMENT_MODE") throw new UserError("Mode tidak valid.");
    await getSubjectCtx(id, ["TEACHER"], true);
    await prisma.subject.update({ where: { id }, data: { currentMode: mode } });
    revalidatePath(`/teacher/subjects/${id}`);
    return { ok: mode === "LEARNING_MODE" ? "Kelas beralih ke Learning Mode." : "Kelas beralih ke Assessment Mode." };
  });
}

export async function setScoreVisibleAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const id = str(fd, "subjectId");
    const visible = str(fd, "visible") === "true";
    await getSubjectCtx(id, ["TEACHER"], true);
    await prisma.subject.update({ where: { id }, data: { isScoreVisible: visible } });
    revalidatePath(`/teacher/subjects/${id}`);
    revalidatePath(`/teacher/subjects/${id}/grades`);
    return { ok: visible ? "Nilai ditampilkan ke siswa." : "Nilai disembunyikan dari siswa." };
  });
}
