import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Miraii Edu", template: "%s · Miraii Edu" },
  description: "LMS berbasis game edukasi untuk institusi sekolah.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="id">
      <body>{children}</body>
    </html>
  );
}
