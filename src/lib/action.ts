import "server-only";
import { unstable_rethrow } from "next/navigation";

/** Error yang pesannya aman ditampilkan ke pengguna. */
export class UserError extends Error {}

export interface FormState {
  error?: string;
  ok?: string;
}

/**
 * Bungkus isi server action: UserError -> pesan ke form, error lain -> pesan generik (dan di-log).
 * redirect()/notFound() dari Next tetap diteruskan.
 */
export async function run(fn: () => Promise<FormState | void>): Promise<FormState> {
  try {
    return (await fn()) ?? {};
  } catch (e) {
    unstable_rethrow(e);
    if (e instanceof UserError) return { error: e.message };
    console.error("[action]", e);
    return { error: "Terjadi kesalahan pada server. Coba lagi." };
  }
}

export function str(fd: FormData, key: string): string {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
}

export function int(fd: FormData, key: string): number {
  return Number.parseInt(str(fd, key), 10);
}
