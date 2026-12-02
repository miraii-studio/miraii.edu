"use client";

import { useActionState, useState } from "react";
import Link from "next/link";
import { registerAction, type FormState } from "@/app/actions/auth";

export function RegisterForm() {
  const [state, action, pending] = useActionState<FormState, FormData>(registerAction, {});
  const [role, setRole] = useState("STUDENT");

  return (
    <form action={action} className="space-y-4">
      <div>
        <label className="mb-1 block text-sm font-medium">Daftar sebagai</label>
        <select name="role" value={role} onChange={(e) => setRole(e.target.value)} className="input">
          <option value="STUDENT">Siswa</option>
          <option value="TEACHER">Guru</option>
        </select>
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium">Nama lengkap</label>
        <input name="name" required className="input" />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium">Email</label>
        <input name="email" type="email" required className="input" />
      </div>
      <div>
        <label className="mb-1 block text-sm font-medium">Password</label>
        <input name="password" type="password" minLength={8} required className="input" />
      </div>
      {role === "TEACHER" && (
        <div>
          <label className="mb-1 block text-sm font-medium">Kode sekolah</label>
          <input name="schoolCode" placeholder="SCH-0000" required className="input uppercase" />
        </div>
      )}
      {state.error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{state.error}</p>}
      <button disabled={pending} className="btn-primary w-full">
        {pending ? "Memproses…" : "Buat akun"}
      </button>
      <p className="text-center text-sm text-slate-500">
        Sudah punya akun?{" "}
        <Link href="/login" className="font-medium text-primary hover:underline">
          Masuk
        </Link>
      </p>
    </form>
  );
}
