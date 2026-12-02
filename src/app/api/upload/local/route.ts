import { NextResponse, type NextRequest } from "next/server";
import { MAX_MATERIAL_BYTES, MAX_QUESTION_IMAGE_BYTES } from "@/lib/limits";
import { usingSupabase, verifyLocalSig, writeLocalObject } from "@/lib/storage";

export const dynamic = "force-dynamic";

/** Penerima upload untuk driver lokal (development). Dinonaktifkan jika Supabase dikonfigurasi. */
export async function PUT(req: NextRequest) {
  if (usingSupabase()) return NextResponse.json({ error: "Not found" }, { status: 404 });
  const q = req.nextUrl.searchParams;
  const p = q.get("path") ?? "";
  const exp = Number(q.get("exp"));
  if (!verifyLocalSig(p, exp, q.get("sig") ?? "")) return NextResponse.json({ error: "Tanda tangan tidak valid." }, { status: 403 });

  const max = p.includes("/question/") ? MAX_QUESTION_IMAGE_BYTES : MAX_MATERIAL_BYTES;
  const data = Buffer.from(await req.arrayBuffer());
  if (data.length === 0 || data.length > max) return NextResponse.json({ error: "Ukuran file tidak valid." }, { status: 400 });
  await writeLocalObject(p, data);
  return NextResponse.json({ ok: true });
}
