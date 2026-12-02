import { logoutAction } from "@/app/actions/auth";
import { ROLE_LABEL, type Role } from "@/lib/auth/rbac";

export function DashboardShell({
  role,
  userName,
  nav,
  banner,
  children,
}: {
  role: Role;
  userName: string;
  nav: { href: string; label: string }[];
  banner?: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="min-h-screen">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-6">
            <div className="flex items-center gap-2">
              <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary font-bold text-white">M</span>
              <span className="font-semibold text-slate-900">Miraii Edu</span>
            </div>
            <nav className="hidden gap-4 text-sm sm:flex">
              {nav.map((n) => (
                <a key={n.href} href={n.href} className="text-slate-600 hover:text-primary">
                  {n.label}
                </a>
              ))}
            </nav>
          </div>
          <div className="flex items-center gap-3 text-sm">
            <div className="text-right leading-tight">
              <div className="font-medium">{userName}</div>
              <div className="text-xs text-slate-500">{ROLE_LABEL[role]}</div>
            </div>
            <form action={logoutAction}>
              <button className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-medium hover:bg-slate-100">
                Keluar
              </button>
            </form>
          </div>
        </div>
      </header>
      {banner}
      <main className="mx-auto max-w-6xl px-4 py-8">{children}</main>
    </div>
  );
}
