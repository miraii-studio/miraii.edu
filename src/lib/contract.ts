/**
 * Contract engine (PRD 3.1). Fungsi murni di atas bisa diuji tanpa DB.
 *
 *  ACTIVE        : now <= contractEnd
 *  GRACE_PERIOD  : contractEnd < now <= contractEnd + 30 hari
 *  EXPIRED       : now > contractEnd + 30 hari  (room di-soft-delete)
 */
import type { Role, SchoolStatusType } from "@/lib/auth/rbac";
import { GRACE_PERIOD_DAYS } from "@/lib/auth/rbac";

const DAY_MS = 24 * 60 * 60 * 1000;

export function graceEndsAt(contractEnd: Date): Date {
  return new Date(contractEnd.getTime() + GRACE_PERIOD_DAYS * DAY_MS);
}

export function computeContractStatus(contractEnd: Date, now: Date = new Date()): SchoolStatusType {
  if (now.getTime() <= contractEnd.getTime()) return "ACTIVE";
  if (now.getTime() <= graceEndsAt(contractEnd).getTime()) return "GRACE_PERIOD";
  return "EXPIRED";
}

export function daysLeftInGrace(contractEnd: Date, now: Date = new Date()): number {
  return Math.max(0, Math.ceil((graceEndsAt(contractEnd).getTime() - now.getTime()) / DAY_MS));
}

export interface ContractAccess {
  /** Boleh membuka dashboard / melihat data. */
  allowed: boolean;
  /** Boleh membuat/mengubah data (modul, kuis, mapel baru). */
  canWrite: boolean;
  reason?: string;
}

/**
 * Matriks akses berdasarkan status kontrak:
 *  - ACTIVE       : semua role normal.
 *  - GRACE_PERIOD : siswa dikunci total; guru read-only (lihat & ekspor nilai); admin/dev normal.
 *  - EXPIRED      : siswa & guru dikunci; admin tetap bisa (renew); dev read-only.
 */
export function getContractAccess(role: Role, status: SchoolStatusType, suspended = false): ContractAccess {
  if (role === "SUPER_ADMIN") return { allowed: true, canWrite: true };

  // Suspend manual oleh Super Admin: guru & siswa dikunci, dev read-only.
  if (suspended) {
    const reason = "Room sekolah ditangguhkan (suspend) oleh admin Miraii Edu.";
    return role === "GAME_DEV"
      ? { allowed: true, canWrite: false, reason }
      : { allowed: false, canWrite: false, reason };
  }

  if (status === "ACTIVE") return { allowed: true, canWrite: true };

  if (status === "GRACE_PERIOD") {
    if (role === "STUDENT")
      return { allowed: false, canWrite: false, reason: "Masa kontrak sekolah telah berakhir. Akses siswa dikunci sementara." };
    return { allowed: true, canWrite: false, reason: "Sekolah dalam masa tenggang 30 hari. Akses hanya-baca." };
  }

  // EXPIRED
  if (role === "GAME_DEV") return { allowed: true, canWrite: false, reason: "Kontrak sekolah berakhir (read-only)." };
  return { allowed: false, canWrite: false, reason: "Kontrak sekolah telah berakhir dan room dinonaktifkan." };
}

/** Status "terbaik" dari beberapa sekolah (untuk siswa yang terdaftar di banyak sekolah). */
export function bestStatus(statuses: SchoolStatusType[]): SchoolStatusType {
  if (statuses.includes("ACTIVE")) return "ACTIVE";
  if (statuses.includes("GRACE_PERIOD")) return "GRACE_PERIOD";
  return "EXPIRED";
}
