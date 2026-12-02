"use server";

import { redirect } from "next/navigation";
import { z } from "zod";
import bcrypt from "bcryptjs";
import { prisma } from "@/lib/prisma";
import { createSession, destroySession } from "@/lib/auth/session";
import { ROLE_HOME, isRole } from "@/lib/auth/rbac";
import { syncSchoolStatus } from "@/lib/contract-sync";

export interface FormState {
  error?: string;
}

const loginSchema = z.object({
  email: z.string().trim().toLowerCase().email("Email tidak valid"),
  password: z.string().min(1, "Password wajib diisi"),
});

export async function loginAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const user = await prisma.user.findUnique({ where: { email: parsed.data.email } });
  // Pesan generik agar tidak membocorkan keberadaan email.
  const ok = user && (await bcrypt.compare(parsed.data.password, user.passwordHash));
  if (!user || !ok) return { error: "Email atau password salah" };

  await createSession({ sub: user.id, role: user.role, name: user.name });

  const next = String(formData.get("next") ?? "");
  const home = ROLE_HOME[user.role];
  // Hanya izinkan redirect internal ke area role yang sama (cegah open redirect).
  redirect(next.startsWith(home) ? next : home);
}

const registerSchema = z
  .object({
    name: z.string().trim().min(2, "Nama minimal 2 karakter"),
    email: z.string().trim().toLowerCase().email("Email tidak valid"),
    password: z.string().min(8, "Password minimal 8 karakter"),
    role: z.string().refine((r) => r === "TEACHER" || r === "STUDENT", "Role tidak valid"),
    schoolCode: z.string().trim().toUpperCase().optional(),
  })
  .refine((d) => d.role !== "TEACHER" || !!d.schoolCode, {
    message: "Kode sekolah wajib diisi untuk guru",
    path: ["schoolCode"],
  });

export async function registerAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, email, password, role, schoolCode } = parsed.data;
  if (!isRole(role)) return { error: "Role tidak valid" };

  if (await prisma.user.findUnique({ where: { email } })) return { error: "Email sudah terdaftar" };

  let schoolId: string | undefined;
  if (role === "TEACHER") {
    const school = await prisma.school.findUnique({ where: { schoolCode: schoolCode! } });
    if (!school) return { error: "Kode sekolah tidak ditemukan" };
    const synced = await syncSchoolStatus(school);
    if (synced.status !== "ACTIVE" || synced.isSuspended)
      return { error: "Kontrak sekolah tidak aktif. Hubungi admin sekolah/Miraii Edu." };
    const used = await prisma.subject.count({ where: { schoolId: school.id } });
    if (used >= school.maxSubjects)
      return { error: `Kuota mata pelajaran sekolah ini sudah penuh (${used}/${school.maxSubjects}). Hubungi admin Miraii Edu.` };
    schoolId = school.id;
  }

  const user = await prisma.user.create({
    data: { name, email, role, schoolId, passwordHash: await bcrypt.hash(password, 10) },
  });
  await createSession({ sub: user.id, role: user.role, name: user.name });
  redirect(ROLE_HOME[user.role]);
}

export async function logoutAction() {
  await destroySession();
  redirect("/login");
}
