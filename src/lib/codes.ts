import { randomInt } from "node:crypto";

/** Generator kode unik, mis. SCH-8921 / BIO-4410. Cek keunikan di DB oleh pemanggil. */
export function generateCode(prefix: string): string {
  const clean = prefix.replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 3).padEnd(3, "X");
  return `${clean}-${randomInt(1000, 10000)}`;
}

export const generateSchoolCode = () => generateCode("SCH");
export const generateSubjectCode = (title: string) => generateCode(title);
