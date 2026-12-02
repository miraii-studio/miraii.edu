/** Batas upload (PRD bagian 4). Aman dipakai di client & server. */
export const MAX_MATERIAL_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_QUESTION_IMAGE_BYTES = 200 * 1024; // 200 KB (WebP)
export const MATERIAL_EXTENSIONS = ["pdf", "ppt", "pptx"] as const;

export type UploadKind = "material" | "question";

export function extensionOf(filename: string): string {
  const i = filename.lastIndexOf(".");
  return i < 0 ? "" : filename.slice(i + 1).toLowerCase();
}

export function validateUpload(kind: UploadKind, filename: string, size: number): string | null {
  if (!Number.isFinite(size) || size <= 0) return "File kosong.";
  const ext = extensionOf(filename);
  if (kind === "material") {
    if (!(MATERIAL_EXTENSIONS as readonly string[]).includes(ext)) return "Format file harus PDF, PPT, atau PPTX.";
    if (size > MAX_MATERIAL_BYTES) return "Ukuran file maksimal 10 MB.";
  } else {
    if (ext !== "webp") return "Gambar soal harus berformat WebP.";
    if (size > MAX_QUESTION_IMAGE_BYTES) return "Gambar soal maksimal 200 KB.";
  }
  return null;
}

export function formatBytes(b: number): string {
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(0)} KB`;
  return `${(b / 1024 / 1024).toFixed(1)} MB`;
}
