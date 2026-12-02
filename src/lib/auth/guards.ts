import "server-only";
import { redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "./session";
import { ROLE_HOME, type Role, type SchoolStatusType } from "./rbac";
import { getContractAccess, type ContractAccess } from "@/lib/contract";
import { syncSchoolStatus } from "@/lib/contract-sync";

/** Wajib login. Redirect ke /login jika tidak ada sesi. */
export async function requireSession() {
  const session = await getSession();
  if (!session) redirect("/login");
  return session;
}

/** Wajib login + salah satu role (defense-in-depth selain middleware). */
export async function requireRole(...roles: Role[]) {
  const session = await requireSession();
  if (!roles.includes(session.role)) redirect(ROLE_HOME[session.role]);
  return session;
}

export interface ContractContext {
  status: SchoolStatusType | null; // null = tidak terikat sekolah (admin/dev/siswa belum join)
  access: ContractAccess;
  schoolName?: string;
  contractEnd?: Date;
  suspended?: boolean;
}

/**
 * Status kontrak level-dashboard untuk user.
 *  - TEACHER : sekolah dari User.schoolId
 *  - STUDENT : seluruh sekolah dari enrollment; sekolah yang masih mengizinkan akses dipilih lebih dulu
 *  - SUPER_ADMIN / GAME_DEV : tidak diblokir kontrak
 * Akses per-mapel memakai getSubjectCtx (src/lib/subject-access.ts).
 */
export async function getContractContext(userId: string, role: Role): Promise<ContractContext> {
  if (role === "SUPER_ADMIN" || role === "GAME_DEV") {
    return { status: null, access: getContractAccess(role, "ACTIVE") };
  }

  if (role === "TEACHER") {
    const user = await prisma.user.findUnique({ where: { id: userId }, include: { school: true } });
    if (!user?.school) return { status: null, access: getContractAccess(role, "ACTIVE") };
    const school = await syncSchoolStatus(user.school);
    const status = school.status as SchoolStatusType;
    return {
      status,
      access: getContractAccess(role, status, school.isSuspended),
      schoolName: school.name,
      contractEnd: school.contractEnd,
      suspended: school.isSuspended,
    };
  }

  // STUDENT
  const enrollments = await prisma.enrollment.findMany({
    where: { studentId: userId },
    include: { subject: { include: { school: true } } },
  });
  if (enrollments.length === 0) return { status: null, access: getContractAccess(role, "ACTIVE") };

  const unique = new Map(enrollments.map((e) => [e.subject.school.id, e.subject.school]));
  const synced = await Promise.all([...unique.values()].map((s) => syncSchoolStatus(s)));
  const evaluated = synced.map((s) => ({
    school: s,
    access: getContractAccess(role, s.status as SchoolStatusType, s.isSuspended),
  }));
  const pick = evaluated.find((e) => e.access.allowed) ?? evaluated[0];
  return {
    status: pick.school.status as SchoolStatusType,
    access: pick.access,
    schoolName: pick.school.name,
    contractEnd: pick.school.contractEnd,
    suspended: pick.school.isSuspended,
  };
}

/**
 * Guard untuk mutasi level-user. Untuk aksi di dalam mapel gunakan getSubjectCtx(..., write=true).
 */
export async function assertCanWrite(userId: string, role: Role) {
  const ctx = await getContractContext(userId, role);
  if (!ctx.access.allowed || !ctx.access.canWrite) {
    throw new Error(ctx.access.reason ?? "Akses tulis ditolak oleh status kontrak sekolah.");
  }
  return ctx;
}
