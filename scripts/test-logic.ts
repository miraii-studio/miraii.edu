/** Uji logika murni (tanpa DB): npm run test:logic */
import { averageScore, computeSubmission, csvCell, type GradeQuestion } from "../src/lib/grading";
import { normalizeVideoEmbedUrl, validateWebglUrl } from "../src/lib/embed";
import { validateUpload } from "../src/lib/limits";

let failed = 0;
function eq(name: string, actual: unknown, expected: unknown) {
  const ok = JSON.stringify(actual) === JSON.stringify(expected);
  if (!ok) failed++;
  console.log(`${ok ? "PASS" : "FAIL"}  ${name}${ok ? "" : `  -> ${JSON.stringify(actual)} (harap ${JSON.stringify(expected)})`}`);
}

// --- grading
const qs: GradeQuestion[] = [
  { id: "a", type: "MULTIPLE_CHOICE", points: 2, correctOption: 1 },
  { id: "b", type: "MULTIPLE_CHOICE", points: 2, correctOption: 0 },
  { id: "c", type: "ESSAY", points: 6, correctOption: null },
];
eq("MC saja: 1 benar dari 2 = 50", computeSubmission(qs.slice(0, 2), [
  { questionId: "a", selectedOption: 1, score: null },
  { questionId: "b", selectedOption: 2, score: null },
]).score, 50);
eq("ada essay belum dinilai = PENDING_REVIEW & score null", computeSubmission(qs, [
  { questionId: "a", selectedOption: 1, score: null },
  { questionId: "b", selectedOption: 0, score: null },
  { questionId: "c", selectedOption: null, score: null },
]), { status: "PENDING_REVIEW", earned: 4, total: 10, pendingEssay: 1, score: null });
eq("essay dinilai 3/6 => (4+3)/10 = 70", computeSubmission(qs, [
  { questionId: "a", selectedOption: 1, score: null },
  { questionId: "b", selectedOption: 0, score: null },
  { questionId: "c", selectedOption: null, score: 3 },
]).score, 70);
eq("skor essay > poin dibatasi", computeSubmission(qs.slice(2), [{ questionId: "c", selectedOption: null, score: 99 }]).score, 100);
eq("jawaban kosong MC = 0", computeSubmission(qs.slice(0, 1), []).score, 0);
eq("rata-rata mengabaikan PENDING_REVIEW", averageScore([
  { status: "GRADED", score: 80 }, { status: "PENDING_REVIEW", score: null }, { status: "GRADED", score: 60 }, undefined, { status: "IN_PROGRESS", score: null },
]), { average: 70, counted: 2 });
eq("rata-rata kosong = null", averageScore([undefined]).average, null);
eq("csv escape koma", csvCell('a,b'), '"a,b"');
eq("csv formula injection", csvCell("=SUM(A1)"), "'=SUM(A1)");
eq("csv angka negatif tetap", csvCell(-5), "-5");

// --- video embed
eq("youtube watch", normalizeVideoEmbedUrl("https://www.youtube.com/watch?v=dQw4w9WgXcQ"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
eq("youtu.be", normalizeVideoEmbedUrl("https://youtu.be/dQw4w9WgXcQ?t=3"), "https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ");
eq("drive view", normalizeVideoEmbedUrl("https://drive.google.com/file/d/1AbCdEfGhIjK/view?usp=sharing"), "https://drive.google.com/file/d/1AbCdEfGhIjK/preview");
eq("video domain lain ditolak", normalizeVideoEmbedUrl("https://evil.com/watch?v=dQw4w9WgXcQ"), null);
eq("video http ditolak", normalizeVideoEmbedUrl("http://youtu.be/dQw4w9WgXcQ"), null);
eq("youtube id salah", normalizeVideoEmbedUrl("https://youtube.com/watch?v=<script>"), null);

// --- webgl url
eq("webgl https ok", validateWebglUrl("https://game-pencernaan.vercel.app").ok, true);
eq("webgl http ditolak", validateWebglUrl("http://game.vercel.app").ok, false);
eq("webgl localhost ditolak", validateWebglUrl("https://localhost:3000/x").ok, false);
eq("webgl IP privat ditolak", validateWebglUrl("https://192.168.1.5/game").ok, false);
eq("webgl javascript: ditolak", validateWebglUrl("javascript:alert(1)").ok, false);
eq("webgl allowlist cocok subdomain", validateWebglUrl("https://a.vercel.app", ["vercel.app"]).ok, true);
eq("webgl allowlist menolak lain", validateWebglUrl("https://a.example.com", ["vercel.app"]).ok, false);

// --- upload
eq("pdf 10MB ok", validateUpload("material", "a.pdf", 10 * 1024 * 1024), null);
eq("pdf > 10MB ditolak", validateUpload("material", "a.pdf", 10 * 1024 * 1024 + 1) !== null, true);
eq("exe ditolak", validateUpload("material", "a.exe", 100) !== null, true);
eq("gambar webp 200KB ok", validateUpload("question", "a.webp", 200 * 1024), null);
eq("gambar png ditolak", validateUpload("question", "a.png", 100) !== null, true);

if (failed) {
  console.error(`\n${failed} tes gagal`);
  process.exit(1);
}
console.log("\nSemua tes logika lulus.");
