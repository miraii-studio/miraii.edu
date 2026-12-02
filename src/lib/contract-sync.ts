import "server-only";
/**
 * Sinkronisasi status kontrak ke database (butuh Prisma, Node runtime).
 */
import { prisma } from "@/lib/prisma";
import { computeContractStatus } from "@/lib/contract";
import { purgeSchoolAssets } from "@/lib/storage/usage";

type SchoolRow = { id: string; contractEnd: Date; status: string; deletedAt: Date | null };

/** Hitung status terbaru sebuah sekolah dan tulis ke DB bila berubah (lazy sync). */
export async function syncSchoolStatus<T extends SchoolRow>(school: T, now = new Date()): Promise<T> {
  const computed = computeContractStatus(school.contractEnd, now);
  const shouldBeDeleted = computed === "EXPIRED";
  const deletedAtMismatch = shouldBeDeleted ? !school.deletedAt : !!school.deletedAt;

  if (computed === school.status && !deletedAtMismatch) return school;

  const becameExpired = computed === "EXPIRED" && school.status !== "EXPIRED";
  const updated = await prisma.school.update({
    where: { id: school.id },
    data: { status: computed, deletedAt: shouldBeDeleted ? school.deletedAt ?? now : null },
  });
  // Transisi ke EXPIRED: bersihkan aset Object Storage (PRD 3.1).
  if (becameExpired) await purgeSchoolAssets(school.id);
  return { ...school, status: updated.status, deletedAt: updated.deletedAt };
}

/** Dipanggil cron harian. Mengembalikan ringkasan perubahan. */
export async function syncAllSchoolStatuses(now = new Date()) {
  const schools = await prisma.school.findMany({
    select: { id: true, contractEnd: true, status: true, deletedAt: true },
  });
  let changed = 0;
  const newlyExpired: string[] = [];
  for (const s of schools) {
    const before = s.status;
    const after = await syncSchoolStatus(s, now);
    if (after.status !== before) {
      changed++;
      if (after.status === "EXPIRED") newlyExpired.push(s.id);
    }
  }
  return { total: schools.length, changed, newlyExpired };
}
