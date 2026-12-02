import 'dotenv/config';
import {
  PrismaClient,
  Role,
  SchoolStatus,
  SubjectMode,
  ModuleItemType,
  GameStatus,
  QuestionType,
  SubmissionStatus,
} from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import bcrypt from "bcryptjs";

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL!;
const pool = new Pool({ connectionString });
const adapter = new PrismaPg(pool);
const prisma = new PrismaClient({ adapter });
const PASSWORD = process.env.SEED_PASSWORD ?? "Miraii#2026";

async function main() {
  const passwordHash = await bcrypt.hash(PASSWORD, 10);

  const now = new Date();
  const contractEnd = new Date(now);
  contractEnd.setFullYear(contractEnd.getFullYear() + 1);

  const school = await prisma.school.upsert({
    where: { schoolCode: "SCH-0001" },
    update: {},
    create: {
      name: "SMA Miraii Contoh",
      schoolCode: "SCH-0001",
      maxSubjects: 10,
      maxStorageMb: 1000,
      contractStart: now,
      contractEnd,
      status: SchoolStatus.ACTIVE,
    },
  });

  const mk = (email: string, name: string, role: Role, schoolId?: string) =>
    prisma.user.upsert({
      where: { email },
      update: {},
      create: { email, name, role, passwordHash, schoolId },
    });

  await mk("admin@miraii.edu", "Super Admin", Role.SUPER_ADMIN);
  await mk("dev@miraii.edu", "Game Developer", Role.GAME_DEV);
  const teacher = await mk("guru@miraii.edu", "Bu Sari (Guru)", Role.TEACHER, school.id);
  const student = await mk("siswa@miraii.edu", "Budi (Siswa)", Role.STUDENT);

  const subject = await prisma.subject.upsert({
    where: { subjectCode: "BIO-4410" },
    update: {},
    create: {
      schoolId: school.id,
      teacherId: teacher.id,
      title: "Biologi Kelas X",
      subjectCode: "BIO-4410",
    },
  });

  await prisma.enrollment.upsert({
    where: { studentId_subjectId: { studentId: student.id, subjectId: subject.id } },
    update: {},
    create: { studentId: student.id, subjectId: subject.id },
  });

  // Contoh modul: 1 slot game (IN_DEVELOPMENT) + 1 kuis (PG & essay).
  if ((await prisma.module.count({ where: { subjectId: subject.id } })) === 0) {
    const mod = await prisma.module.create({
      data: { subjectId: subject.id, title: "Bab 1 — Sistem Pencernaan", orderIndex: 0 },
    });
    await prisma.moduleItem.create({
      data: {
        moduleId: mod.id,
        type: "GAME_SLOT",
        orderIndex: 0,
        title: "Petualangan Makanan",
        learningGoal: "Siswa memahami urutan organ pencernaan.",
        keyConcepts: "Mulut, kerongkongan, lambung, usus halus, usus besar",
        themePreference: "Petualangan",
        gameStatus: "IN_DEVELOPMENT",
      },
    });
    await prisma.quiz.create({
      data: {
        moduleId: mod.id,
        title: "Kuis Sistem Pencernaan",
        questions: {
          create: [
            { type: "MULTIPLE_CHOICE", orderIndex: 0, text: "Organ tempat penyerapan sari makanan?", options: ["Lambung", "Usus halus", "Kerongkongan", "Hati"], correctOption: 1, points: 2 },
            { type: "ESSAY", orderIndex: 1, text: "Jelaskan proses pencernaan mekanis di mulut.", points: 3 },
          ],
        },
      },
    });
  }

  console.log("Seed selesai. Password semua akun:", PASSWORD);
  console.table([
    { role: "SUPER_ADMIN", email: "admin@miraii.edu" },
    { role: "GAME_DEV", email: "dev@miraii.edu" },
    { role: "TEACHER", email: "guru@miraii.edu" },
    { role: "STUDENT", email: "siswa@miraii.edu" },
  ]);
  console.log("School code: SCH-0001 | Subject code: BIO-4410");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
