# Miraii Edu

LMS berbasis game edukasi (Next.js App Router · TypeScript · Tailwind `#4D7FEA` · Prisma + Supabase). Phase 1–3 selesai.

## Setup lokal

```bash
npm install
docker compose up -d        # PostgreSQL lokal (lihat docker-compose.yml)
cp .env.example .env        # isi DATABASE_URL, DIRECT_URL, AUTH_SECRET, CRON_SECRET
npm run db:push
npm run db:seed
npm run test:contract && npm run test:logic
npm run dev
```

Tanpa `SUPABASE_*`, file upload disimpan di `.uploads/` (hanya untuk development). Untuk produksi isi
`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, dan buat bucket **private** bernama `SUPABASE_BUCKET`.

Akun seed (password `Miraii#2026`): `admin@`, `dev@`, `guru@`, `siswa@` `miraii.edu`. School code `SCH-0001`, subject code `BIO-4410`
(sudah berisi 1 modul, 1 slot game, dan 1 kuis contoh).

## Fitur per role

| Role | Fitur |
|---|---|
| Super Admin | CRUD School Room, kuota mapel & storage, Renew, Suspend; lihat/hapus semua mapel; input/override & publish URL game |
| Game Dev | Antrean game (brief + unduh materi referensi), input `webgl_url`, pratinjau iframe, publish |
| Guru | Buat mapel (kode otomatis, cek kuota), modul fleksibel (materi PDF/PPT ≤10 MB + video embed, slot game), Mode Switcher, Quiz Builder (PG & essay, gambar → WebP ≤200 KB di browser), panel penilaian essay, rekap nilai, show/hide nilai, export CSV |
| Siswa | Join via subject_code, materi/video/game (16:9 + fullscreen) saat Learning Mode, kuis saat Assessment Mode, lihat nilai bila diizinkan |

## Aturan penting yang diterapkan

- **Kontrak:** ACTIVE → GRACE_PERIOD (30 hari; siswa dikunci, guru read-only, bisa export) → EXPIRED (soft-delete + aset storage dibersihkan). Renew mengembalikan ke ACTIVE. Suspend manual mengunci guru & siswa.
- **Edge case #1:** siswa yang sudah memulai kuis boleh menyelesaikan walau mode kembali ke Learning; siswa lain tidak bisa memulai.
- **Edge case #2:** kuis dengan essay belum dinilai = `PENDING_REVIEW`, tidak masuk rata-rata.
- **Edge case #3:** file lama dihapus dari storage saat diganti/dihapus (materi, gambar soal, modul, mapel, kuis).
- **Edge case #4:** kuota mapel penuh → pembuatan mapel ditolak dengan pesan jelas (juga dicek saat guru mendaftar).
- Materi & gambar soal berada di bucket private; diakses via `/api/files/*` yang mengecek role, enrollment, mode, dan kontrak, lalu redirect ke signed URL 2 menit.
- Upload langsung browser → storage via signed URL (menghindari batas body 4,5 MB Vercel).
- Video wajib URL YouTube/Google Drive (dinormalisasi ke embed). URL WebGL wajib https, bukan host privat, dan dapat dibatasi lewat `WEBGL_ALLOWED_HOSTS`.

## Matriks akses kontrak

| Status | Siswa | Guru | Admin | Dev |
|---|---|---|---|---|
| ACTIVE | normal | normal | normal | normal |
| GRACE_PERIOD | dikunci | read-only (+export) | normal | read-only |
| EXPIRED | dikunci | dikunci | normal (renew) | read-only |
| Suspended | dikunci | dikunci | normal | read-only |

## Asumsi & penyimpangan dari PRD (mohon dikonfirmasi)

1. Model tambahan: Module, ModuleItem, Quiz, Question, Submission, Answer; field `User.schoolId`, `School.deletedAt`, `School.isSuspended`, `Subject.isScoreVisible`, `ModuleItem.fileName`, `Question.imageSizeBytes`.
2. Nilai kuis = persentase poin (0–100). Rata-rata akhir hanya dari kuis `GRADED`; kuis yang belum dikerjakan **tidak** dihitung 0.
3. Setiap siswa hanya satu kali mengerjakan tiap kuis. Soal dikunci (tidak bisa diubah/dihapus) setelah ada pengerjaan.
4. Satu guru boleh membuat beberapa mapel selama kuota sekolah belum penuh.
5. Materi wajib punya file PDF/PPT; video opsional.

## Belum teruji

Kode belum dijalankan end-to-end (tanpa `npm install` di lingkungan pembuatan). Logika murni teruji (`test:contract`, `test:logic`).
Alur upload Supabase (signed upload URL) belum dicoba terhadap project Supabase asli — uji pertama kali dengan satu PDF dan satu gambar soal.
