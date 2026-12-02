import { NextResponse, type NextRequest } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";
import { accessFor } from "@/lib/file-access";
import { buildGradebook } from "@/lib/gradebook";
import { csvCell } from "@/lib/grading";

export const dynamic = "force-dynamic";

/** Export rekap nilai (CSV). Tetap tersedia saat GRACE_PERIOD (guru read-only). */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ subjectId: string }> }) {
  const { subjectId } = await params;
  const session = await getSession();
  if (!session || session.role !== "TEACHER") return NextResponse.json({ error: "Tidak diizinkan." }, { status: 403 });

  const subject = await prisma.subject.findUnique({ where: { id: subjectId }, include: { school: true } });
  if (!subject || subject.teacherId !== session.sub) return NextResponse.json({ error: "Tidak ditemukan." }, { status: 404 });
  const access = accessFor("TEACHER", subject.school);
  if (!access.allowed) return NextResponse.json({ error: access.reason ?? "Akses ditolak." }, { status: 403 });

  const { quizzes, rows } = await buildGradebook(subjectId);
  const header = ["Nama", "Email", ...quizzes.map((q) => q.title), "Rata-rata", "Kuis dihitung"];
  const lines = [header.map(csvCell).join(",")];
  for (const r of rows) {
    const cells = r.cells.map((c) => (!c ? "" : c.status === "GRADED" ? c.score : c.status === "PENDING_REVIEW" ? "PENDING_REVIEW" : "IN_PROGRESS"));
    lines.push([r.name, r.email, ...cells, r.average, r.counted].map(csvCell).join(","));
  }
  const body = "﻿" + lines.join("\r\n") + "\r\n"; // BOM agar Excel membaca UTF-8
  return new NextResponse(body, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="nilai-${subject.subjectCode}.csv"`,
      "Cache-Control": "no-store",
    },
  });
}
