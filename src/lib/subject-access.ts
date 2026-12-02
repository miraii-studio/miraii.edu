import "server-only";
import { notFound, redirect } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";
import { ROLE_HOME, type Role, type SchoolStatusType } from "@/lib/auth/rbac";
import { getContractAccess } from "@/lib/contract";
import { syncSchoolStatus } from "@/lib/contract-sync";
import { UserError } from "@/lib/action";

/** Muat mapel + cek kepemilikan/enrollment + status kontrak sekolah mapel tsb. */
async function load(userId: string, role: Role, subjectId: string) {
  const subject = await prisma.subject.findUnique({
    where: { id: subjectId },
    include: { school: true, teacher: { select: { id: true, name: true } } },
  });
  if (!subject) return null;
  if (role === "TEACHER" && subject.teacherId !== userId) return null;
  if (role === "STUDENT") {
    const enr = await prisma.enrollment.findUnique({
      where: { studentId_subjectId: { studentId: userId, subjectId } },
      select: { id: true },
    });
    if (!enr) return null;
  }
  const school = await syncSchoolStatus(subject.school);
  const access = getContractAccess(role, school.status as SchoolStatusType, school.isSuspended);
  return { subject: { ...subject, school }, school, access };
}

/** Untuk server action: lempar UserError bila tidak berhak / kontrak tidak mengizinkan. */
export async function getSubjectCtx(subjectId: string, roles: Role[], write = false) {
  const session = await getSession();
  if (!session || !roles.includes(session.role)) throw new UserError("Anda tidak memiliki akses.");
  const ctx = await load(session.sub, session.role, subjectId);
  if (!ctx) throw new UserError("Mata pelajaran tidak ditemukan.");
  if (!ctx.access.allowed) throw new UserError(ctx.access.reason ?? "Akses ditolak.");
  if (write && !ctx.access.canWrite) throw new UserError(ctx.access.reason ?? "Akses hanya-baca.");
  return { session, ...ctx };
}

/** Untuk halaman: 404 bila tidak ada/bukan hak, redirect ke home bila kontrak mengunci. */
export async function pageSubject(subjectId: string, roles: Role[]) {
  const session = await getSession();
  if (!session) redirect("/login");
  if (!roles.includes(session.role)) redirect(ROLE_HOME[session.role]);
  const ctx = await load(session.sub, session.role, subjectId);
  if (!ctx) notFound();
  if (!ctx.access.allowed) redirect(ROLE_HOME[session.role]);
  return { session, ...ctx };
}
