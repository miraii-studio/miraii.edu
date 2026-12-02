/** Uji logika kontrak tanpa DB: npm run test:contract */
import { computeContractStatus, getContractAccess, graceEndsAt, daysLeftInGrace } from "../src/lib/contract";

let failed = 0;
function eq(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  -> ${JSON.stringify(actual)} (harap ${JSON.stringify(expected)})`}`);
}

const end = new Date("2026-06-30T00:00:00Z");
const day = 86_400_000;
const at = (ms: number) => new Date(end.getTime() + ms);

eq("tepat di contractEnd = ACTIVE", computeContractStatus(end, end), "ACTIVE");
eq("1 ms setelah end = GRACE_PERIOD", computeContractStatus(end, at(1)), "GRACE_PERIOD");
eq("hari ke-30 = GRACE_PERIOD", computeContractStatus(end, at(30 * day)), "GRACE_PERIOD");
eq("30 hari + 1 ms = EXPIRED", computeContractStatus(end, at(30 * day + 1)), "EXPIRED");
eq("kontrak diperpanjang kembali ACTIVE", computeContractStatus(new Date(end.getTime() + 365 * day), at(10 * day)), "ACTIVE");
eq("graceEndsAt = end + 30 hari", graceEndsAt(end).getTime(), end.getTime() + 30 * day);
eq("sisa grace di hari ke-10 = 20", daysLeftInGrace(end, at(10 * day)), 20);

eq("siswa @GRACE dikunci", getContractAccess("STUDENT", "GRACE_PERIOD").allowed, false);
eq("guru @GRACE read-only", getContractAccess("TEACHER", "GRACE_PERIOD"), {
  allowed: true,
  canWrite: false,
  reason: "Sekolah dalam masa tenggang 30 hari. Akses hanya-baca.",
});
eq("guru @EXPIRED dikunci", getContractAccess("TEACHER", "EXPIRED").allowed, false);
eq("admin @EXPIRED tetap bisa", getContractAccess("SUPER_ADMIN", "EXPIRED").canWrite, true);
eq("guru @ACTIVE bisa tulis", getContractAccess("TEACHER", "ACTIVE").canWrite, true);
eq("suspend: guru dikunci", getContractAccess("TEACHER", "ACTIVE", true).allowed, false);
eq("suspend: siswa dikunci", getContractAccess("STUDENT", "ACTIVE", true).allowed, false);
eq("suspend: admin tetap bisa", getContractAccess("SUPER_ADMIN", "ACTIVE", true).canWrite, true);

if (failed) {
  console.error(`\n${failed} tes gagal`);
  process.exit(1);
}
console.log("\nSemua tes kontrak lulus.");
