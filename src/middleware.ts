import { NextResponse, type NextRequest } from "next/server";
import { verifyToken } from "@/lib/auth/token";
import { requiredRoleForPath, ROLE_HOME, SESSION_COOKIE } from "@/lib/auth/rbac";

/**
 * RBAC middleware (Edge runtime).
 * - Rute /admin, /dev, /teacher, /student wajib login + role yang sesuai.
 * - User yang sudah login & membuka /login atau /register diarahkan ke dashboard-nya.
 * Pengecekan kontrak sekolah (butuh DB) dilakukan di server layout via guards.ts.
 */
export async function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  const session = await verifyToken(req.cookies.get(SESSION_COOKIE)?.value);
  const requiredRole = requiredRoleForPath(pathname);

  if (requiredRole) {
    if (!session) {
      const url = req.nextUrl.clone();
      url.pathname = "/login";
      url.search = "";
      url.searchParams.set("next", pathname);
      const res = NextResponse.redirect(url);
      if (req.cookies.get(SESSION_COOKIE)) res.cookies.delete(SESSION_COOKIE); // token invalid/expired
      return res;
    }
    if (session.role !== requiredRole) {
      const url = req.nextUrl.clone();
      url.pathname = ROLE_HOME[session.role];
      url.search = "";
      return NextResponse.redirect(url);
    }
    return NextResponse.next();
  }

  if (session && (pathname === "/login" || pathname === "/register")) {
    const url = req.nextUrl.clone();
    url.pathname = ROLE_HOME[session.role];
    url.search = "";
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico).*)"],
};
