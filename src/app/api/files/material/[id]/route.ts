import type { NextRequest } from "next/server";
import { materialResponse } from "@/lib/file-access";

export const dynamic = "force-dynamic";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  return materialResponse((await params).id);
}
