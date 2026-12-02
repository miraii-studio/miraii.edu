// Edge-safe (tanpa import Prisma / next/headers) — dipakai middleware & server.
export const ROLES = ["SUPER_ADMIN", "GAME_DEV", "TEACHER", "STUDENT"] as const;
export type Role = (typeof ROLES)[number];

export type SchoolStatusType = "ACTIVE" | "GRACE_PERIOD" | "EXPIRED";

export const SESSION_COOKIE = "miraii_session";
export const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 hari
export const GRACE_PERIOD_DAYS = 30;

/** Prefix rute -> role yang diizinkan (RBAC). */
export const ROUTE_ROLES: Record<string, Role> = {
  "/admin": "SUPER_ADMIN",
  "/dev": "GAME_DEV",
  "/teacher": "TEACHER",
  "/student": "STUDENT",
};

export const ROLE_HOME: Record<Role, string> = {
  SUPER_ADMIN: "/admin",
  GAME_DEV: "/dev",
  TEACHER: "/teacher",
  STUDENT: "/student",
};

export const ROLE_LABEL: Record<Role, string> = {
  SUPER_ADMIN: "Super Admin",
  GAME_DEV: "Game Developer",
  TEACHER: "Guru",
  STUDENT: "Siswa",
};

export function isRole(value: unknown): value is Role {
  return typeof value === "string" && (ROLES as readonly string[]).includes(value);
}

/** Kembalikan role yang dibutuhkan untuk sebuah path, atau null jika rute publik. */
export function requiredRoleForPath(pathname: string): Role | null {
  for (const [prefix, role] of Object.entries(ROUTE_ROLES)) {
    if (pathname === prefix || pathname.startsWith(prefix + "/")) return role;
  }
  return null;
}
