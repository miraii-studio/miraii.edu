"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { run, str, UserError, type FormState } from "@/lib/action";
import { getSubjectCtx } from "@/lib/subject-access";
import { validateUpload } from "@/lib/limits";
import { pathBelongsTo, removeObjects, statObject } from "@/lib/storage";
import { adjustUsage, assertStorageQuota, deleteStoredFiles } from "@/lib/storage/usage";

async function quizCtx(quizId: string) {
  const quiz = await prisma.quiz.findUnique({
    where: { id: quizId },
    include: { module: { select: { id: true, subjectId: true } }, _count: { select: { submissions: true } } },
  });
  if (!quiz) throw new UserError("Kuis tidak ditemukan.");
  const ctx = await getSubjectCtx(quiz.module.subjectId, ["TEACHER"], true);
  return { quiz, ...ctx };
}

function touch(subjectId: string, moduleId: string) {
  revalidatePath(`/teacher/subjects/${subjectId}`);
  revalidatePath(`/teacher/subjects/${subjectId}/modules/${moduleId}/quiz`);
}

/** Soal yang sudah dikerjakan siswa tidak boleh diubah agar nilai tetap konsisten. */
function assertEditable(submissions: number) {
  if (submissions > 0) throw new UserError("Kuis sudah dikerjakan siswa, sehingga soal tidak dapat diubah atau dihapus.");
}

export async function createQuizAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const moduleId = str(fd, "moduleId");
    const mod = await prisma.module.findUnique({ where: { id: moduleId }, select: { id: true, title: true, subjectId: true } });
    if (!mod) throw new UserError("Modul tidak ditemukan.");
    await getSubjectCtx(mod.subjectId, ["TEACHER"], true);
    if (await prisma.quiz.findUnique({ where: { moduleId }, select: { id: true } })) throw new UserError("Modul ini sudah memiliki kuis.");
    const title = str(fd, "title") || `Kuis ${mod.title}`;
    await prisma.quiz.create({ data: { moduleId, title: title.slice(0, 150) } });
    touch(mod.subjectId, moduleId);
    return { ok: "Kuis dibuat." };
  });
}

export async function deleteQuizAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { quiz, subject } = await quizCtx(str(fd, "quizId"));
    const imgs = await prisma.question.findMany({ where: { quizId: quiz.id, imagePath: { not: null } }, select: { imagePath: true, imageSizeBytes: true } });
    await prisma.quiz.delete({ where: { id: quiz.id } }); // cascade soal, submission, jawaban
    await deleteStoredFiles(subject.schoolId, imgs.map((q) => ({ path: q.imagePath, size: q.imageSizeBytes })));
    touch(quiz.module.subjectId, quiz.module.id);
    return { ok: "Kuis dihapus." };
  });
}

const OPTION_KEYS = ["optA", "optB", "optC", "optD", "optE"] as const;

const baseSchema = z.object({
  type: z.enum(["MULTIPLE_CHOICE", "ESSAY"]),
  text: z.string().trim().min(3, "Teks soal minimal 3 karakter").max(3000),
  points: z.coerce.number().int().min(1, "Poin minimal 1").max(100),
});

/** Buat atau ubah soal (jika questionId terisi). */
export async function saveQuestionAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { quiz, subject } = await quizCtx(str(fd, "quizId"));
    assertEditable(quiz._count.submissions);

    const base = baseSchema.safeParse(Object.fromEntries(fd));
    if (!base.success) throw new UserError(base.error.issues[0].message);
    const { type, text, points } = base.data;

    let options: string[] | null = null;
    let correctOption: number | null = null;
    if (type === "MULTIPLE_CHOICE") {
      // Pertahankan urutan huruf; hanya opsi terisi yang dipakai.
      const filled = OPTION_KEYS.map((k, i) => ({ i, v: str(fd, k).slice(0, 500) })).filter((o) => o.v);
      if (filled.length < 2) throw new UserError("Pilihan ganda minimal memiliki 2 opsi.");
      const correctRaw = Number.parseInt(str(fd, "correct"), 10);
      const idx = filled.findIndex((o) => o.i === correctRaw);
      if (idx < 0) throw new UserError("Pilih jawaban yang benar (harus pada opsi yang terisi).");
      options = filled.map((o) => o.v);
      correctOption = idx;
    }

    // Gambar soal (sudah dikompres WebP & diunggah klien)
    const imagePath = str(fd, "imagePath");
    let newImage: { path: string; size: number } | null = null;
    if (imagePath) {
      if (!pathBelongsTo(imagePath, subject.schoolId, "question")) throw new UserError("Gambar tidak valid.");
      const size = await statObject(imagePath);
      if (size == null) throw new UserError("Gambar belum terunggah. Coba lagi.");
      const invalid = validateUpload("question", "q.webp", size);
      if (invalid) {
        await removeObjects([imagePath]);
        throw new UserError(invalid);
      }
      newImage = { path: imagePath, size };
    }

    const questionId = str(fd, "questionId");
    const existing = questionId
      ? await prisma.question.findFirst({ where: { id: questionId, quizId: quiz.id } })
      : null;
    if (questionId && !existing) {
      if (newImage) await removeObjects([newImage.path]);
      throw new UserError("Soal tidak ditemukan.");
    }

    if (newImage) {
      const delta = newImage.size - (existing?.imageSizeBytes ?? 0);
      if (delta > 0) {
        try {
          await assertStorageQuota(subject.schoolId, delta);
        } catch (e) {
          await removeObjects([newImage.path]);
          throw new UserError(e instanceof Error ? e.message : "Kuota storage penuh.");
        }
      }
    }

    const removeImage = str(fd, "removeImage") === "on" && !newImage;
    const imageData = newImage
      ? { imagePath: newImage.path, imageSizeBytes: newImage.size }
      : removeImage
        ? { imagePath: null, imageSizeBytes: null }
        : {};

    const data = { type, text, points, options: options ?? Prisma.DbNull, correctOption, ...imageData };

    if (existing) {
      await prisma.question.update({
        where: { id: existing.id },
        data,
      });
      // Edge case #3: gambar lama dihapus saat diganti/dihapus.
      if ((newImage || removeImage) && existing.imagePath) {
        await removeObjects([existing.imagePath]);
        await adjustUsage(subject.schoolId, -(existing.imageSizeBytes ?? 0));
      }
      if (newImage) await adjustUsage(subject.schoolId, newImage.size);
    } else {
      const last = await prisma.question.findFirst({ where: { quizId: quiz.id }, orderBy: { orderIndex: "desc" }, select: { orderIndex: true } });
      await prisma.question.create({
        data: { quizId: quiz.id, orderIndex: (last?.orderIndex ?? -1) + 1, ...data },
      });
      if (newImage) await adjustUsage(subject.schoolId, newImage.size);
    }
    touch(quiz.module.subjectId, quiz.module.id);
    return { ok: existing ? "Soal diperbarui." : "Soal ditambahkan." };
  });
}

export async function deleteQuestionAction(_: FormState, fd: FormData): Promise<FormState> {
  return run(async () => {
    const { quiz, subject } = await quizCtx(str(fd, "quizId"));
    assertEditable(quiz._count.submissions);
    const q = await prisma.question.findFirst({ where: { id: str(fd, "questionId"), quizId: quiz.id } });
    if (!q) throw new UserError("Soal tidak ditemukan.");
    await prisma.question.delete({ where: { id: q.id } });
    await deleteStoredFiles(subject.schoolId, [{ path: q.imagePath, size: q.imageSizeBytes }]); // orphan cleanup
    touch(quiz.module.subjectId, quiz.module.id);
    return { ok: "Soal dihapus." };
  });
}
