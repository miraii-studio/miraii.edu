import "server-only";
import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";
import type { Role, SchoolStatusType } from "@/lib/auth/rbac";
import { computeContractStatus, getContractAccess } from "@/lib/contract";
import { createSignedDownloadUrl, readLocalObject } from "@/lib/storage";
import { extensionOf } from "@/lib/limits";

const MIME: Record<string, string> = {
  pdf: "application/pdf",
  ppt: "application/vnd.ms-powerpoint",
  pptx: "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  webp: "image/webp",
};

export function accessFor(role: Role, school: { contractEnd: Date; isSuspended: boolean }) {
  const status: SchoolStatusType = computeContractStatus(school.contractEnd);
  return getContractAccess(role, status, school.isSuspended);
}

/** Kirim objek: redirect ke signed URL (Supabase) atau stream dari disk (lokal). */
export async function serveObject(objectPath: string, filename: string) {
  const signed = await createSignedDownloadUrl(objectPath);
  if (signed) return NextResponse.redirect(signed, 302);
  const data = await readLocalObject(objectPath);
  if (!data) return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });
  const ext = extensionOf(objectPath);
  return new NextResponse(new Uint8Array(data), {
    headers: {
      "Content-Type": MIME[ext] ?? "application/octet-stream",
      "Content-Disposition": `inline; filename="${encodeURIComponent(filename)}"`,
      "Cache-Control": "private, max-age=300",
    },
  });
}

export async function materialResponse(itemId: string) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const item = await prisma.moduleItem.findUnique({
    where: { id: itemId },
    include: { module: { include: { subject: { include: { school: true } } } } },
  });
  if (!item?.filePath) return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });
  const subject = item.module.subject;
  const access = accessFor(session.role, subject.school);
  if (!access.allowed) return NextResponse.json({ error: access.reason ?? "Akses ditolak." }, { status: 403 });

  let permitted = false;
  if (session.role === "SUPER_ADMIN" || session.role === "GAME_DEV") permitted = true;
  else if (session.role === "TEACHER") permitted = subject.teacherId === session.sub;
  else if (session.role === "STUDENT") {
    const enr = await prisma.enrollment.findUnique({
      where: { studentId_subjectId: { studentId: session.sub, subjectId: subject.id } },
      select: { id: true },
    });
    // Materi hanya terbuka saat LEARNING_MODE (PRD 3.2).
    permitted = !!enr && subject.currentMode === "LEARNING_MODE";
  }
  if (!permitted) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  return serveObject(item.filePath, item.fileName ?? "materi");
}

export async function questionImageResponse(questionId: string) {
  const session = await getSession();
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const q = await prisma.question.findUnique({
    where: { id: questionId },
    include: { quiz: { include: { module: { include: { subject: { include: { school: true } } } } } } },
  });
  if (!q?.imagePath) return NextResponse.json({ error: "File tidak ditemukan." }, { status: 404 });
  const subject = q.quiz.module.subject;
  const access = accessFor(session.role, subject.school);
  if (!access.allowed) return NextResponse.json({ error: access.reason ?? "Akses ditolak." }, { status: 403 });

  let permitted = false;
  if (session.role === "SUPER_ADMIN") permitted = true;
  else if (session.role === "TEACHER") permitted = subject.teacherId === session.sub;
  else if (session.role === "STUDENT") {
    // Gambar soal hanya untuk siswa yang sedang mengerjakan kuis tersebut.
    const sub = await prisma.submission.findUnique({
      where: { quizId_studentId: { quizId: q.quizId, studentId: session.sub } },
      select: { status: true },
    });
    permitted = sub?.status === "IN_PROGRESS";
  }
  if (!permitted) return NextResponse.json({ error: "Akses ditolak." }, { status: 403 });
  return serveObject(q.imagePath, "soal.webp");
}
