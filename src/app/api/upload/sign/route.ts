import { NextResponse, type NextRequest } from "next/server";
import { z } from "zod";
import { prisma } from "@/lib/prisma";
import { getSession } from "@/lib/auth/session";
import { getContractContext } from "@/lib/auth/guards";
import { validateUpload } from "@/lib/limits";
import { buildObjectPath, createSignedUpload } from "@/lib/storage";
import { assertStorageQuota } from "@/lib/storage/usage";

export const dynamic = "force-dynamic";

const bodySchema = z.object({
  kind: z.enum(["material", "question"]),
  filename: z.string().min(1).max(200),
  size: z.number().int().positive(),
});

/**
 * Minta URL upload langsung ke Object Storage (menghindari batas body 4,5 MB di Vercel).
 * Hanya guru yang kontraknya ACTIVE. Path dibentuk server dan terikat ke sekolah guru.
 */
export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session || session.role !== "TEACHER") return NextResponse.json({ error: "Tidak diizinkan." }, { status: 403 });

  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  const { kind, filename, size } = parsed.data;

  const invalid = validateUpload(kind, filename, size);
  if (invalid) return NextResponse.json({ error: invalid }, { status: 400 });

  const ctx = await getContractContext(session.sub, "TEACHER");
  if (!ctx.access.allowed || !ctx.access.canWrite)
    return NextResponse.json({ error: ctx.access.reason ?? "Akses tulis ditolak." }, { status: 403 });

  const teacher = await prisma.user.findUnique({ where: { id: session.sub }, select: { schoolId: true } });
  if (!teacher?.schoolId) return NextResponse.json({ error: "Guru belum terdaftar di sekolah." }, { status: 400 });

  try {
    await assertStorageQuota(teacher.schoolId, size);
    const signed = await createSignedUpload(buildObjectPath(teacher.schoolId, kind, filename));
    return NextResponse.json(signed);
  } catch (e) {
    return NextResponse.json({ error: e instanceof Error ? e.message : "Gagal menyiapkan upload." }, { status: 400 });
  }
}
