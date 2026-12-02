import { daysLeftInGrace } from "@/lib/contract";
import type { ContractContext } from "@/lib/auth/guards";

/** Banner di atas dashboard saat sekolah dalam masa tenggang. */
export function ContractBanner({ ctx }: { ctx: ContractContext }) {
  if (ctx.status !== "GRACE_PERIOD") return null;
  const days = ctx.contractEnd ? daysLeftInGrace(ctx.contractEnd) : null;
  return (
    <div className="border-b border-amber-200 bg-amber-50">
      <div className="mx-auto max-w-6xl px-4 py-2 text-sm text-amber-800">
        <strong>Masa tenggang kontrak{ctx.schoolName ? ` — ${ctx.schoolName}` : ""}.</strong> Akses hanya-baca
        (lihat &amp; ekspor rekap nilai). {days !== null && `Sisa ${days} hari sebelum room dinonaktifkan.`} Hubungi
        Miraii Edu untuk perpanjangan.
      </div>
    </div>
  );
}

/** Halaman pengganti saat akses diblokir oleh status kontrak. */
export function ContractBlocked({ ctx }: { ctx: ContractContext }) {
  return (
    <div className="card mx-auto max-w-lg text-center">
      <h1 className="text-xl font-bold text-slate-900">Akses dikunci</h1>
      <p className="mt-2 text-sm text-slate-600">{ctx.access.reason}</p>
      {ctx.schoolName && <p className="mt-1 text-sm text-slate-500">Sekolah: {ctx.schoolName}</p>}
      <p className="mt-4 text-sm text-slate-500">Silakan hubungi pihak sekolah atau admin Miraii Edu.</p>
    </div>
  );
}
