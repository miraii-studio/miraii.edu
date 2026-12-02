import "server-only";
import { prisma } from "@/lib/prisma";
import { removeObjects } from "./index";

const MB = 1024 * 1024;

/** Tambah/kurangi pemakaian storage sekolah (byte). Tidak pernah di bawah 0. */
export async function adjustUsage(schoolId: string, deltaBytes: number) {
  if (!deltaBytes) return;
  const school = await prisma.school.findUnique({ where: { id: schoolId }, select: { usedStorageMb: true } });
  if (!school) return;
  const next = Math.max(0, school.usedStorageMb + deltaBytes / MB);
  await prisma.school.update({ where: { id: schoolId }, data: { usedStorageMb: next } });
}

/** Lempar error jika upload tambahan melebihi kuota storage sekolah. */
export async function assertStorageQuota(schoolId: string, addBytes: number) {
  const school = await prisma.school.findUnique({
    where: { id: schoolId },
    select: { usedStorageMb: true, maxStorageMb: true },
  });
  if (!school) throw new Error("Sekolah tidak ditemukan.");
  if (school.usedStorageMb + addBytes / MB > school.maxStorageMb) {
    throw new Error(
      `Kuota storage sekolah penuh (${school.usedStorageMb.toFixed(1)} / ${school.maxStorageMb} MB). Hubungi admin Miraii Edu.`,
    );
  }
}

/** Hapus file dari Object Storage dan kurangi pemakaian (orphan cleanup, PRD edge case #3). */
export async function deleteStoredFiles(schoolId: string, files: { path: string | null; size: number | null }[]) {
  const real = files.filter((f): f is { path: string; size: number | null } => !!f.path);
  if (real.length === 0) return;
  await removeObjects(real.map((f) => f.path));
  await adjustUsage(schoolId, -real.reduce((n, f) => n + (f.size ?? 0), 0));
}

/** File milik semua modul dalam subject tertentu (sebelum subject/modul dihapus). */
export async function collectSubjectFiles(subjectIds: string[]) {
  const [items, questions] = await Promise.all([
    prisma.moduleItem.findMany({
      where: { module: { subjectId: { in: subjectIds } }, filePath: { not: null } },
      select: { filePath: true, fileSizeBytes: true },
    }),
    prisma.question.findMany({
      where: { quiz: { module: { subjectId: { in: subjectIds } } }, imagePath: { not: null } },
      select: { imagePath: true, imageSizeBytes: true },
    }),
  ]);
  return [
    ...items.map((i) => ({ path: i.filePath, size: i.fileSizeBytes })),
    ...questions.map((q) => ({ path: q.imagePath, size: q.imageSizeBytes })),
  ];
}

/** Dipanggil saat sekolah menjadi EXPIRED: bersihkan seluruh aset (PRD 3.1). */
export async function purgeSchoolAssets(schoolId: string) {
  const subjects = await prisma.subject.findMany({ where: { schoolId }, select: { id: true } });
  const ids = subjects.map((s) => s.id);
  if (ids.length === 0) return;
  const files = await collectSubjectFiles(ids);
  await removeObjects(files.map((f) => f.path).filter((p): p is string => !!p));
  await prisma.$transaction([
    prisma.moduleItem.updateMany({
      where: { module: { subjectId: { in: ids } }, filePath: { not: null } },
      data: { filePath: null, fileUrl: null, fileSizeBytes: null, fileName: null },
    }),
    prisma.question.updateMany({
      where: { quiz: { module: { subjectId: { in: ids } } }, imagePath: { not: null } },
      data: { imagePath: null, imageUrl: null, imageSizeBytes: null },
    }),
    prisma.school.update({ where: { id: schoolId }, data: { usedStorageMb: 0 } }),
  ]);
}
