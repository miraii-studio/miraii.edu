import { Suspense } from "react";
import { AuthCard } from "@/components/layout/auth-card";
import { LoginForm } from "./login-form";

export const metadata = { title: "Masuk" };

export default function LoginPage() {
  return (
    <AuthCard title="Masuk ke Miraii Edu" subtitle="Gunakan akun yang diberikan sekolah Anda.">
      <Suspense>
        <LoginForm />
      </Suspense>
    </AuthCard>
  );
}
