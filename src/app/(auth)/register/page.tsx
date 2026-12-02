import { AuthCard } from "@/components/layout/auth-card";
import { RegisterForm } from "./register-form";

export const metadata = { title: "Daftar" };

export default function RegisterPage() {
  return (
    <AuthCard title="Buat akun" subtitle="Siswa bergabung ke kelas dengan kode mapel setelah mendaftar.">
      <RegisterForm />
    </AuthCard>
  );
}
