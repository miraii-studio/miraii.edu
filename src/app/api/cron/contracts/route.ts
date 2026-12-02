import { NextResponse, type NextRequest } from "next/server";
import { syncAllSchoolStatuses } from "@/lib/contract-sync";

export const dynamic = "force-dynamic";

/** Vercel Cron: sinkronisasi status kontrak sekolah (ACTIVE -> GRACE_PERIOD -> EXPIRED). */
export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }
  const result = await syncAllSchoolStatuses();
  return NextResponse.json({ ok: true, ...result });
}
