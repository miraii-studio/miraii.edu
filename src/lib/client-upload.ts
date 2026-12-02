"use client";
import { MAX_QUESTION_IMAGE_BYTES, type UploadKind, validateUpload } from "@/lib/limits";

/** Kompres gambar di sisi klien menjadi WebP <= 200 KB (PRD 3.2 & bagian 4). */
export async function compressToWebp(file: File, maxBytes = MAX_QUESTION_IMAGE_BYTES): Promise<File> {
  if (!file.type.startsWith("image/")) throw new Error("File harus berupa gambar.");
  const bitmap = await createImageBitmap(file);
  let maxDim = 1280;
  for (let round = 0; round < 6; round++) {
    const scale = Math.min(1, maxDim / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("Browser tidak mendukung kompresi gambar.");
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const q of [0.85, 0.75, 0.65, 0.55, 0.45, 0.35, 0.25]) {
      const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, "image/webp", q));
      if (!blob || blob.type !== "image/webp") throw new Error("Browser ini tidak mendukung format WebP. Gunakan Chrome/Edge/Firefox terbaru.");
      if (blob.size <= maxBytes) {
        const name = file.name.replace(/\.[^.]+$/, "") + ".webp";
        return new File([blob], name, { type: "image/webp" });
      }
    }
    maxDim = Math.round(maxDim * 0.75);
  }
  throw new Error("Gambar terlalu besar/kompleks untuk dikompres hingga 200 KB. Gunakan gambar yang lebih sederhana.");
}

export interface UploadedFile {
  path: string;
  size: number;
  name: string;
}

/** Upload langsung ke Object Storage lewat signed URL dari /api/upload/sign. */
export async function uploadFile(kind: UploadKind, file: File): Promise<UploadedFile> {
  const invalid = validateUpload(kind, file.name, file.size);
  if (invalid) throw new Error(invalid);

  const signRes = await fetch("/api/upload/sign", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ kind, filename: file.name, size: file.size }),
  });
  const sign = (await signRes.json().catch(() => ({}))) as { error?: string; driver?: string; uploadUrl?: string; path?: string };
  if (!signRes.ok || !sign.uploadUrl || !sign.path) throw new Error(sign.error ?? "Gagal menyiapkan upload.");

  let res: Response;
  if (sign.driver === "supabase") {
    const body = new FormData();
    body.append("cacheControl", "3600");
    body.append("", file);
    res = await fetch(sign.uploadUrl, { method: "PUT", body });
  } else {
    res = await fetch(sign.uploadUrl, { method: "PUT", body: file });
  }
  if (!res.ok) throw new Error("Upload gagal. Coba lagi.");
  return { path: sign.path, size: file.size, name: file.name };
}
