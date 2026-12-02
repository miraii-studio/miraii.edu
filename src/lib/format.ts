const WIB_MS = 7 * 60 * 60 * 1000;

export const fmtDate = (d: Date) =>
  d.toLocaleDateString("id-ID", { day: "numeric", month: "short", year: "numeric", timeZone: "Asia/Jakarta" });

/** YYYY-MM-DD (zona WIB) untuk <input type="date">. */
export const toDateInput = (d: Date) => new Date(d.getTime() + WIB_MS).toISOString().slice(0, 10);

/** Tanggal mulai = 00:00 WIB, tanggal berakhir = 23:59:59 WIB. */
export const parseDateStart = (v: string) => new Date(`${v}T00:00:00+07:00`);
export const parseDateEnd = (v: string) => new Date(`${v}T23:59:59+07:00`);

export const fmtScore = (n: number | null | undefined) => (n == null ? "–" : (Math.round(n * 10) / 10).toString());
