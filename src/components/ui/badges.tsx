const STATUS_STYLE: Record<string, string> = {
  ACTIVE: "bg-emerald-100 text-emerald-700",
  GRACE_PERIOD: "bg-amber-100 text-amber-700",
  EXPIRED: "bg-red-100 text-red-700",
  SUSPENDED: "bg-slate-200 text-slate-700",
  LEARNING_MODE: "bg-primary-100 text-primary-700",
  ASSESSMENT_MODE: "bg-orange-100 text-orange-700",
  IN_DEVELOPMENT: "bg-amber-100 text-amber-700",
  PUBLISHED: "bg-emerald-100 text-emerald-700",
  IN_PROGRESS: "bg-sky-100 text-sky-700",
  PENDING_REVIEW: "bg-amber-100 text-amber-700",
  GRADED: "bg-emerald-100 text-emerald-700",
};

const LABEL: Record<string, string> = {
  LEARNING_MODE: "Learning Mode",
  ASSESSMENT_MODE: "Assessment Mode",
  IN_DEVELOPMENT: "Dalam Pengembangan",
  PUBLISHED: "Published",
  IN_PROGRESS: "Sedang Dikerjakan",
  PENDING_REVIEW: "Menunggu Penilaian",
  GRADED: "Dinilai",
  GRACE_PERIOD: "Grace Period",
  SUSPENDED: "Suspended",
};

export function Badge({ value }: { value: string }) {
  return (
    <span className={`inline-block rounded-full px-2 py-0.5 text-xs font-semibold ${STATUS_STYLE[value] ?? "bg-slate-100 text-slate-700"}`}>
      {LABEL[value] ?? value}
    </span>
  );
}

export function Field({ label, children, hint }: { label: string; children: React.ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium text-slate-700">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-400">{hint}</span>}
    </label>
  );
}
