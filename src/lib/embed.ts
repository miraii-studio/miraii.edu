/**
 * Validasi & normalisasi URL (pure, bisa diuji tanpa DB).
 *  - Video: hanya YouTube / Google Drive -> disimpan sebagai URL embed.
 *  - WebGL : wajib https, bukan host lokal/privat, opsional allowlist via env.
 */

const YT_ID = /^[A-Za-z0-9_-]{11}$/;
const DRIVE_ID = /^[A-Za-z0-9_-]{10,}$/;

function parseUrl(raw: string): URL | null {
  try {
    return new URL(raw.trim());
  } catch {
    return null;
  }
}

/** Kembalikan URL embed yang aman, atau null bila bukan YouTube/Google Drive yang valid. */
export function normalizeVideoEmbedUrl(raw: string): string | null {
  const u = parseUrl(raw);
  if (!u || u.protocol !== "https:") return null;
  const host = u.hostname.replace(/^www\./, "").replace(/^m\./, "");

  if (host === "youtube.com" || host === "youtube-nocookie.com") {
    let id: string | null = null;
    if (u.pathname === "/watch") id = u.searchParams.get("v");
    else {
      const m = u.pathname.match(/^\/(?:embed|shorts|live)\/([^/?]+)/);
      if (m) id = m[1];
    }
    return id && YT_ID.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === "youtu.be") {
    const id = u.pathname.slice(1);
    return YT_ID.test(id) ? `https://www.youtube-nocookie.com/embed/${id}` : null;
  }
  if (host === "drive.google.com") {
    const m = u.pathname.match(/^\/file\/d\/([^/]+)/);
    const id = m?.[1] ?? (u.pathname === "/open" ? u.searchParams.get("id") : null);
    return id && DRIVE_ID.test(id) ? `https://drive.google.com/file/d/${id}/preview` : null;
  }
  return null;
}

function isPrivateHost(host: string): boolean {
  if (host === "localhost" || host.endsWith(".localhost") || host.endsWith(".local") || host.endsWith(".internal"))
    return true;
  if (host.startsWith("[")) return true; // IPv6 literal
  const m = host.match(/^(\d+)\.(\d+)\.(\d+)\.(\d+)$/);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254);
}

/**
 * Validasi URL game Unity WebGL. `allowedHosts` (mis. dari env WEBGL_ALLOWED_HOSTS)
 * bila diisi membatasi domain; entri boleh "vercel.app" (cocok subdomain juga).
 */
export function validateWebglUrl(raw: string, allowedHosts: string[] = []): { ok: true; url: string } | { ok: false; error: string } {
  const u = parseUrl(raw);
  if (!u) return { ok: false, error: "URL tidak valid." };
  if (u.protocol !== "https:") return { ok: false, error: "URL game wajib memakai https://." };
  if (u.username || u.password) return { ok: false, error: "URL tidak boleh memuat kredensial." };
  const host = u.hostname.toLowerCase();
  if (isPrivateHost(host)) return { ok: false, error: "Host lokal/privat tidak diizinkan." };
  if (allowedHosts.length > 0) {
    const ok = allowedHosts.some((h) => host === h || host.endsWith("." + h));
    if (!ok) return { ok: false, error: `Domain tidak diizinkan. Gunakan: ${allowedHosts.join(", ")}.` };
  }
  return { ok: true, url: u.toString() };
}

export function webglAllowedHosts(): string[] {
  return (process.env.WEBGL_ALLOWED_HOSTS ?? "")
    .split(",")
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
}
