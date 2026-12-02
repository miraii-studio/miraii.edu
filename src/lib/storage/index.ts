import "server-only";
/**
 * Abstraksi Object Storage.
 *  - Supabase Storage (bucket PRIVATE) bila SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY diisi.
 *  - Fallback filesystem lokal (.uploads/) untuk development tanpa Supabase.
 * Akses file selalu lewat /api/files/* yang mengecek izin, lalu redirect ke signed URL singkat.
 */
import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";
import { extensionOf, type UploadKind } from "@/lib/limits";

const SUPABASE_URL = process.env.SUPABASE_URL?.replace(/\/$/, "");
const SERVICE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY;
const BUCKET = process.env.SUPABASE_BUCKET ?? "miraii-assets";
const LOCAL_DIR = path.resolve(process.cwd(), ".uploads");

export const usingSupabase = () => Boolean(SUPABASE_URL && SERVICE_KEY);

const PATH_RE = /^[0-9a-f-]{36}\/(material|question)\/[0-9a-f-]{36}\.(pdf|ppt|pptx|webp)$/;
export const isValidObjectPath = (p: string) => PATH_RE.test(p);

/** Path objek dibentuk server-side: {schoolId}/{kind}/{uuid}.{ext} */
export function buildObjectPath(schoolId: string, kind: UploadKind, filename: string): string {
  return `${schoolId}/${kind}/${randomUUID()}.${extensionOf(filename)}`;
}

/** Pastikan path milik sekolah tertentu & bertipe yang benar (cegah referensi file sekolah lain). */
export function pathBelongsTo(p: string, schoolId: string, kind: UploadKind): boolean {
  return isValidObjectPath(p) && p.startsWith(`${schoolId}/${kind}/`);
}

function supaHeaders(extra: Record<string, string> = {}) {
  return { Authorization: `Bearer ${SERVICE_KEY}`, apikey: SERVICE_KEY!, ...extra };
}

// ---- Signed upload -------------------------------------------------------

function localSig(p: string, exp: number) {
  return createHmac("sha256", process.env.AUTH_SECRET ?? "").update(`${p}:${exp}`).digest("hex");
}

export function verifyLocalSig(p: string, exp: number, sig: string): boolean {
  if (!isValidObjectPath(p) || exp < Date.now()) return false;
  const a = Buffer.from(localSig(p, exp));
  const b = Buffer.from(sig);
  return a.length === b.length && timingSafeEqual(a, b);
}

export interface SignedUpload {
  driver: "supabase" | "local";
  uploadUrl: string;
  path: string;
}

export async function createSignedUpload(objectPath: string): Promise<SignedUpload> {
  if (usingSupabase()) {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/upload/sign/${BUCKET}/${objectPath}`, {
      method: "POST",
      headers: supaHeaders({ "Content-Type": "application/json" }),
      body: "{}",
    });
    if (!res.ok) throw new Error(`Gagal membuat URL upload (${res.status}).`);
    const data = (await res.json()) as { url?: string };
    if (!data.url) throw new Error("Respons Supabase tidak valid.");
    const uploadUrl = data.url.startsWith("http") ? data.url : `${SUPABASE_URL}/storage/v1${data.url}`;
    return { driver: "supabase", uploadUrl, path: objectPath };
  }
  const exp = Date.now() + 10 * 60 * 1000;
  const q = new URLSearchParams({ path: objectPath, exp: String(exp), sig: localSig(objectPath, exp) });
  return { driver: "local", uploadUrl: `/api/upload/local?${q}`, path: objectPath };
}

export async function writeLocalObject(objectPath: string, data: Buffer) {
  const full = path.join(LOCAL_DIR, objectPath);
  await fs.mkdir(path.dirname(full), { recursive: true });
  await fs.writeFile(full, data);
}

export async function readLocalObject(objectPath: string): Promise<Buffer | null> {
  try {
    return await fs.readFile(path.join(LOCAL_DIR, objectPath));
  } catch {
    return null;
  }
}

// ---- Stat / download / delete -------------------------------------------

/** Ukuran objek (byte) atau null bila tidak ada. */
export async function statObject(objectPath: string): Promise<number | null> {
  if (usingSupabase()) {
    const res = await fetch(`${SUPABASE_URL}/storage/v1/object/authenticated/${BUCKET}/${objectPath}`, {
      method: "HEAD",
      headers: supaHeaders(),
    });
    if (!res.ok) return null;
    const len = Number(res.headers.get("content-length"));
    return Number.isFinite(len) ? len : null;
  }
  try {
    return (await fs.stat(path.join(LOCAL_DIR, objectPath))).size;
  } catch {
    return null;
  }
}

/** Signed URL download singkat (Supabase). Mengembalikan null bila driver lokal. */
export async function createSignedDownloadUrl(objectPath: string, expiresIn = 120): Promise<string | null> {
  if (!usingSupabase()) return null;
  const res = await fetch(`${SUPABASE_URL}/storage/v1/object/sign/${BUCKET}/${objectPath}`, {
    method: "POST",
    headers: supaHeaders({ "Content-Type": "application/json" }),
    body: JSON.stringify({ expiresIn }),
  });
  if (!res.ok) return null;
  const data = (await res.json()) as { signedURL?: string };
  if (!data.signedURL) return null;
  return data.signedURL.startsWith("http") ? data.signedURL : `${SUPABASE_URL}/storage/v1${data.signedURL}`;
}

/** Hapus objek (best-effort; error tidak dilempar agar transaksi DB tidak gagal). */
export async function removeObjects(paths: string[]): Promise<void> {
  const valid = paths.filter(isValidObjectPath);
  if (valid.length === 0) return;
  try {
    if (usingSupabase()) {
      await fetch(`${SUPABASE_URL}/storage/v1/object/${BUCKET}`, {
        method: "DELETE",
        headers: supaHeaders({ "Content-Type": "application/json" }),
        body: JSON.stringify({ prefixes: valid }),
      });
    } else {
      await Promise.all(valid.map((p) => fs.rm(path.join(LOCAL_DIR, p), { force: true })));
    }
  } catch (e) {
    console.error("[storage] gagal menghapus objek", valid, e);
  }
}
