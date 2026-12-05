// Logika pengisian data demo. Dipakai oleh `prisma/seed.js` dan nanti oleh
// endpoint POST /api/demo/reset, supaya keduanya menghasilkan data yang sama.
// Semua nama lembaga, klien, dan orang adalah fiktif (dibuat dengan faker).
import { fakerID_ID as faker } from "@faker-js/faker";
import bcrypt from "bcryptjs";
import { HOLIDAYS } from "./holidays.js";
import { buildViolations } from "../monitoring/violations.js";
import { defaultWarningMessage } from "../monitoring/warnings.js";

const DAY_MS = 24 * 60 * 60 * 1000;
const DEMO_PASSWORD = "demo1234";

const LEMBAGA = [
  { name: "PT Sertifika Nusantara", code: "SNU" },
  { name: "LS Agro Mutu Indonesia", code: "AMI" },
  { name: "PT Cakrawala Mutu Lestari", code: "CML" },
  { name: "LS Bumi Hijau Sertifikasi", code: "BHS" },
  { name: "PT Verindo Kebun Lestari", code: "VKL" },
  { name: "LS Cipta Tani Mutu", code: "CTM" },
  { name: "PT Nirmala Sertifikasi Agro", code: "NSA" },
  { name: "LS Puncak Mutu Kopi", code: "PMK" },
];

const PROVINCES = [
  "Aceh",
  "Sumatera Utara",
  "Sumatera Selatan",
  "Bengkulu",
  "Lampung",
  "Jawa Barat",
  "Jawa Tengah",
  "Jawa Timur",
  "Bali",
  "Nusa Tenggara Timur",
  "Sulawesi Selatan",
  "Papua",
];

const SCOPES = [
  "Budidaya kopi arabika",
  "Budidaya kopi robusta",
  "Budidaya dan pascapanen kopi arabika",
  "Budidaya dan pascapanen kopi robusta",
  "Pengolahan biji kopi (green bean)",
];

const FARMER_GROUP_WORDS_A = ["Sumber", "Tunas", "Mekar", "Harapan", "Karya", "Sinar", "Bukit", "Lembah"];
const FARMER_GROUP_WORDS_B = ["Makmur", "Jaya", "Lestari", "Mandiri", "Sejahtera", "Hijau", "Bersama", "Abadi"];

// Komposisi klien. Kategori pelaporan sertifikat dibuat lengkap supaya
// semua hasil rule 5.2 muncul di demo. Dua kategori terakhir untuk
// pemberitahuan kedaluwarsa (rule 5.7): 7 + 1 klien, sehingga dengan pembagian
// LS bergiliran setiap LS (termasuk LS akun lembaga) kebagian satu. Total 200 klien.
const PLAN = [
  { category: "proses", count: 30 },
  { category: "tepat_waktu", count: 69 },
  { category: "teguran_1", count: 15 },
  { category: "teguran_2", count: 12 },
  { category: "belum_lapor", count: 15 },
  { category: "beku", count: 30 },
  { category: "cabut", count: 20 },
  { category: "segera_kedaluwarsa", count: 7 },
  { category: "kedaluwarsa", count: 1 },
  { category: "kedaluwarsa_lama", count: 1 },
];

// Skenario penilikan yang dipaksakan di awal supaya tiap jenis
// pelanggaran rule 5.5 pasti muncul, lalu sisanya acak.
const SURVEILLANCE_SCENARIOS = ["normal", "tidak_melaksanakan", "terlambat", "telat_lapor"];

// ---------- helper tanggal (UTC, tanpa jam) ----------

function utcDate(year, monthIndex, day) {
  return new Date(Date.UTC(year, monthIndex, day));
}

function startOfDayUTC(date) {
  return utcDate(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate());
}

function addDays(date, days) {
  return new Date(date.getTime() + days * DAY_MS);
}

// Tambah bulan; jika tanggal tidak ada di bulan tujuan (mis. 31 Feb),
// pakai hari terakhir bulan itu.
function addMonths(date, months) {
  const year = date.getUTCFullYear();
  const month = date.getUTCMonth() + months;
  const lastDay = utcDate(year, month + 1, 0).getUTCDate();
  return utcDate(year, month, Math.min(date.getUTCDate(), lastDay));
}

function toKey(date) {
  return date.toISOString().slice(0, 10);
}

function firstOfNextMonth(date) {
  return utcDate(date.getUTCFullYear(), date.getUTCMonth() + 1, 1);
}

function randomDateBetween(from, to) {
  const span = Math.max(0, Math.round((to - from) / DAY_MS));
  return addDays(from, faker.number.int({ min: 0, max: span }));
}

// ---------- pembuat data ----------

function makeClientName(businessType) {
  if (businessType === "kelompok_tani") {
    const a = faker.helpers.arrayElement(FARMER_GROUP_WORDS_A);
    const b = faker.helpers.arrayElement(FARMER_GROUP_WORDS_B);
    return `Kelompok Tani ${a} ${b} ${faker.location.city()}`;
  }
  return `PT Kopi ${faker.person.lastName()} ${faker.helpers.arrayElement(FARMER_GROUP_WORDS_B)}`;
}

function baseClient(lembagaId, businessType) {
  const isCompany = businessType === "perusahaan";
  return {
    lembagaId,
    name: makeClientName(businessType),
    address: `${faker.location.streetAddress()}, ${faker.location.city()}`,
    contactPerson: faker.person.fullName(),
    businessType,
    scope: faker.helpers.arrayElement(SCOPES),
    province: faker.helpers.arrayElement(PROVINCES),
    farmAreaHa: faker.number.float({ min: isCompany ? 50 : 10, max: isCompany ? 1500 : 300, fractionDigits: 2 }),
    productivityTonHa: faker.number.float({ min: 0.5, max: 2.5, fractionDigits: 2 }),
  };
}

// Pilih tanggal terbit yang tenggat lapornya (tgl 1 bulan berikutnya) jatuh
// di hari kerja, supaya selisih hari di data demo tepat masuk kategorinya.
function pickIssuedAt(today, minDaysAgo, maxDaysAgo, holidayKeys) {
  for (;;) {
    const issuedAt = randomDateBetween(addDays(today, -maxDaysAgo), addDays(today, -minDaysAgo));
    const deadline = firstOfNextMonth(issuedAt);
    const weekday = deadline.getUTCDay();
    const isJanFirst = deadline.getUTCMonth() === 0;
    if (weekday !== 0 && weekday !== 6 && !isJanFirst && !holidayKeys.has(toKey(deadline))) {
      return { issuedAt, deadline };
    }
  }
}

// Hari keterlambatan lapor sertifikat (dihitung dari tenggat) per kategori.
// [hariLaluMin, hariLaluMax] adalah rentang umur sertifikat yang aman.
const REPORT_CATEGORY = {
  tepat_waktu: { delay: "on_time", daysAgo: [60, 1600], status: "aktif" },
  teguran_1: { delay: [1, 5], daysAgo: [60, 1600], status: "aktif" },
  teguran_2: { delay: [6, 8], daysAgo: [60, 1600], status: "aktif" },
  belum_lapor: { delay: null, daysAgo: [40, 900], status: "aktif" },
  beku: { delay: [9, 180], daysAgo: [240, 1600], status: "beku" },
  cabut: { delay: [181, 500], daysAgo: [560, 1600], status: "cabut" },
  // Sertifikat berlaku 5 tahun (±1825 hari): terbit 1740–1820 hari lalu berarti
  // berakhir sekitar 5–85 hari lagi; 1835–1855 hari lalu berarti sudah lewat.
  segera_kedaluwarsa: { delay: "on_time", daysAgo: [1740, 1820], status: "aktif" },
  kedaluwarsa: { delay: "on_time", daysAgo: [1835, 1850], status: "aktif" },
  // Kedaluwarsa sekitar 40–55 hari: muncul rekomendasi "Bekukan" (rule 5.8, > 30 hari).
  kedaluwarsa_lama: { delay: "on_time", daysAgo: [1866, 1880], status: "aktif" },
};

// Tanggal mulai beku (rule 5.8). Dihitung tanpa faker supaya data lain tidak
// bergeser: dua klien beku pertama sudah > 60 hari (muncul rekomendasi "Cabut"),
// sisanya 5–54 hari.
function frozenDaysAgo(frozenIndex) {
  if (frozenIndex < 2) return 70 + frozenIndex * 15;
  return 5 + ((frozenIndex * 13) % 50);
}

function makeCertifiedClient(lembaga, sequenceNo, category, today, holidayKeys) {
  const businessType = faker.datatype.boolean({ probability: 0.6 }) ? "perusahaan" : "kelompok_tani";
  const config = REPORT_CATEGORY[category];
  const { issuedAt, deadline } = pickIssuedAt(today, config.daysAgo[0], config.daysAgo[1], holidayKeys);

  const audit2Date = addDays(issuedAt, -faker.number.int({ min: 20, max: 45 }));
  const audit1Date = addDays(audit2Date, -faker.number.int({ min: 20, max: 60 }));
  const contractDate = addDays(audit1Date, -faker.number.int({ min: 14, max: 60 }));
  const correctiveDoneDate = addDays(audit2Date, faker.number.int({ min: 5, max: 15 }));

  let certificateReportedAt = null;
  if (config.delay === "on_time") {
    // Antara tanggal terbit dan tenggat (inklusif).
    certificateReportedAt = randomDateBetween(issuedAt, deadline);
  } else if (config.delay) {
    const delay = faker.number.int({ min: config.delay[0], max: config.delay[1] });
    certificateReportedAt = addDays(deadline, delay);
  }

  return {
    ...baseClient(lembaga.id, businessType),
    contractDate,
    audit1Date,
    audit2Date,
    correctiveDoneDate,
    certificateNumber: `SKL-${lembaga.code}-${issuedAt.getUTCFullYear()}-${String(sequenceNo).padStart(4, "0")}`,
    issuedAt,
    expiresAt: addDays(addMonths(issuedAt, 60), -1),
    certificateReportedAt,
    status: config.status,
  };
}

function makeProcessClient(lembaga, today) {
  const businessType = faker.datatype.boolean({ probability: 0.6 }) ? "perusahaan" : "kelompok_tani";
  const contractDate = addDays(today, -faker.number.int({ min: 10, max: 300 }));
  const audit1Date = addDays(contractDate, faker.number.int({ min: 20, max: 60 }));
  const audit2Date = addDays(audit1Date, faker.number.int({ min: 20, max: 60 }));
  const correctiveDoneDate = addDays(audit2Date, faker.number.int({ min: 5, max: 20 }));
  const onlyPast = (date) => (date <= today ? date : null);

  const client = {
    ...baseClient(lembaga.id, businessType),
    contractDate,
    audit1Date: onlyPast(audit1Date),
    audit2Date: null,
    correctiveDoneDate: null,
    status: "proses",
  };
  if (client.audit1Date) client.audit2Date = onlyPast(audit2Date);
  if (client.audit2Date) client.correctiveDoneDate = onlyPast(correctiveDoneDate);
  return client;
}

// Bulan target penilikan sesuai SPEC 5.3.
const SURVEILLANCE_MONTHS = {
  perusahaan: [12, 24, 36, 48],
  kelompok_tani: [18, 39],
};

function makeSurveillances(client, today, nextScenario) {
  const months = SURVEILLANCE_MONTHS[client.businessType];
  const pastTargets = months.map((m) => addMonths(client.issuedAt, m)).filter((t) => t < today);
  const rows = [];

  months.forEach((m, index) => {
    const sequence = index + 1;
    const targetDate = addMonths(client.issuedAt, m);
    const row = { clientId: client.id, sequence, targetDate, conductedAt: null, reportedAt: null, status: "terjadwal" };

    if (targetDate >= today) {
      rows.push(row);
      return;
    }

    // Klien aktif mendapat variasi pelanggaran. "Tidak melaksanakan" hanya
    // untuk target terakhir yang sudah lewat, agar urutannya masuk akal.
    const isLatestPast = sequence === pastTargets.length;
    let scenario = "normal";
    if (client.status === "aktif") {
      scenario = nextScenario();
      if (scenario === "tidak_melaksanakan" && !isLatestPast) scenario = "normal";
    }

    if (scenario === "tidak_melaksanakan") {
      row.status = "terlambat";
      rows.push(row);
      return;
    }

    if (scenario === "terlambat") {
      row.conductedAt = addDays(targetDate, faker.number.int({ min: 3, max: 40 }));
      row.status = "terlambat";
    } else {
      row.conductedAt = addDays(targetDate, -faker.number.int({ min: 0, max: 30 }));
      row.status = "selesai";
    }
    if (row.conductedAt > today) row.conductedAt = today;

    if (scenario === "telat_lapor") {
      // Jauh melewati tanggal 1 bulan berikutnya, agar pasti lewat tenggat.
      row.reportedAt = addDays(firstOfNextMonth(row.conductedAt), faker.number.int({ min: 15, max: 40 }));
    } else {
      // Masih di bulan yang sama dengan pelaksanaan, pasti sebelum tenggat.
      const endOfMonth = addDays(firstOfNextMonth(row.conductedAt), -1);
      row.reportedAt = randomDateBetween(row.conductedAt, endOfMonth);
    }
    if (row.reportedAt > today) row.reportedAt = null;

    rows.push(row);
  });

  return rows;
}

function scenarioPicker() {
  let forced = 0;
  return () => {
    // Ulangi daftar skenario tiga kali dulu, lalu acak berbobot.
    if (forced < SURVEILLANCE_SCENARIOS.length * 3) {
      return SURVEILLANCE_SCENARIOS[forced++ % SURVEILLANCE_SCENARIOS.length];
    }
    return faker.helpers.weightedArrayElement([
      { weight: 70, value: "normal" },
      { weight: 10, value: "tidak_melaksanakan" },
      { weight: 10, value: "terlambat" },
      { weight: 10, value: "telat_lapor" },
    ]);
  };
}

/**
 * Kosongkan database lalu isi data demo.
 * @param {import("@prisma/client").PrismaClient} prisma
 * @param {{ today?: Date }} [options] tanggal acuan; default hari ini (UTC)
 */
export async function seedDatabase(prisma, options = {}) {
  const today = startOfDayUTC(options.today ?? new Date());
  faker.seed(20261204);

  const holidayKeys = new Set(HOLIDAYS.map((h) => h.date));
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);

  // Kosongkan semua tabel data dan RESET penghitung id (RESTART IDENTITY).
  // deleteMany tidak mereset autoincrement, sehingga setiap seed ulang memberi
  // id baru. Sesi login (JWT) menyimpan id user dan lembagaId, jadi id yang
  // berubah membuat sesi lama rusak (data kosong, error foreign key). Karena
  // faker memakai seed tetap dan urutan insert selalu sama, id hasil seed kini
  // identik di setiap run. Nama tabel = nama model (tanpa @@map).
  await prisma.$executeRawUnsafe(
    'TRUNCATE TABLE "Warning", "Resolution", "Surveillance", "Client", "User", "Lembaga", "Holiday" RESTART IDENTITY CASCADE',
  );

  await prisma.holiday.createMany({
    data: HOLIDAYS.map((h) => ({ date: new Date(`${h.date}T00:00:00Z`), name: h.name })),
  });

  const lembagaList = await prisma.lembaga.createManyAndReturn({
    data: LEMBAGA.map((l, i) => ({
      ...l,
      accreditedAt: utcDate(2018 + (i % 5), (i * 3) % 12, 10 + i),
      isActive: true,
    })),
  });

  const users = await prisma.user.createManyAndReturn({
    data: [
      { username: "admin", passwordHash, role: "admin" },
      { username: "pengawas", passwordHash, role: "pengawas" },
      // Akun lembaga terikat ke LS pertama di daftar (dicari via kode, bukan urutan hasil insert).
      { username: "lembaga", passwordHash, role: "lembaga", lembagaId: lembagaList.find((l) => l.code === LEMBAGA[0].code).id },
    ],
  });
  const admin = users.find((u) => u.username === "admin");
  const pengawas = users.find((u) => u.username === "pengawas");

  // Bangun data klien. Lembaga dibagi bergiliran supaya semua LS punya
  // klien di setiap kategori.
  const clientData = [];
  // Kategori disimpan per nomor sertifikat: urutan baris hasil insert
  // tidak dijamin sama dengan urutan data yang dikirim.
  const categoryByCertificate = new Map();
  let counter = 0;
  let frozenIndex = 0;
  // Klien yang sertifikatnya sudah kedaluwarsa dipasang ke LS akun lembaga,
  // supaya akun itu juga melihat daftar "Kedaluwarsa" di dashboard.
  const ownLembaga = lembagaList.find((l) => l.code === LEMBAGA[0].code);
  for (const { category, count } of PLAN) {
    for (let i = 0; i < count; i++) {
      const lembaga = category === "kedaluwarsa" ? ownLembaga : lembagaList[counter % lembagaList.length];
      counter++;
      const client =
        category === "proses"
          ? makeProcessClient(lembaga, today)
          : makeCertifiedClient(lembaga, counter, category, today, holidayKeys);
      if (client.status === "beku") client.frozenAt = addDays(today, -frozenDaysAgo(frozenIndex++));
      clientData.push(client);
      if (client.certificateNumber) categoryByCertificate.set(client.certificateNumber, category);
    }
  }

  const clients = await prisma.client.createManyAndReturn({ data: clientData });

  const nextScenario = scenarioPicker();
  const surveillanceData = clients
    .filter((c) => c.issuedAt)
    .flatMap((c) => makeSurveillances(c, today, nextScenario));
  await prisma.surveillance.createMany({ data: surveillanceData });

  // Tindak lanjut pelanggaran (SPEC 6.4). Beberapa sudah ditandai langsung oleh admin, agar
  // status "Sudah ditindaklanjuti" terlihat di halaman Monitoring.
  const resolutions = [];
  const approve = (row) => {
    row.status = "disetujui";
    row.reviewedById = admin.id;
    row.reviewedAt = row.resolvedAt;
  };
  clients.forEach((c) => {
    if (categoryByCertificate.get(c.certificateNumber) === "teguran_1" && resolutions.length < 3) {
      resolutions.push({
        clientId: c.id,
        stage: "sertifikat",
        resolvedAt: addDays(today, -faker.number.int({ min: 1, max: 30 })),
        note: "Teguran tertulis sudah dikirim ke lembaga.",
        userId: admin.id,
      });
      approve(resolutions.at(-1));
    }
  });
  const lateSurveillance = surveillanceData.filter((s) => s.status === "terlambat" && s.conductedAt).slice(0, 2);
  for (const s of lateSurveillance) {
    resolutions.push({
      clientId: s.clientId,
      stage: `penilikan_${s.sequence}`,
      resolvedAt: addDays(today, -faker.number.int({ min: 1, max: 30 })),
      note: "Klarifikasi keterlambatan penilikan sudah diterima.",
      userId: admin.id,
    });
    approve(resolutions.at(-1));
  }

  // Pengajuan dari akun lembaga (pelapor) yang menunggu peninjauan pengawas/admin,
  // dan satu yang ditolak pengawas. Semuanya pelanggaran yang pasti aktif, pada
  // klien LS akun lembaga dan (klien, tahapan) yang belum dipakai.
  // Panggilan faker ditaruh setelah yang lama supaya data demo lain tidak bergeser.
  const lembagaUser = users.find((u) => u.username === "lembaga");
  const used = new Set(resolutions.map((r) => `${r.clientId}:${r.stage}`));
  const ownCertificate = (category) =>
    clients.filter(
      (c) =>
        c.lembagaId === ownLembaga.id &&
        categoryByCertificate.get(c.certificateNumber) === category &&
        !used.has(`${c.id}:sertifikat`),
    );
  const submit = (clientId, stage, note) => {
    resolutions.push({
      clientId,
      stage,
      status: "diajukan",
      resolvedAt: addDays(today, -faker.number.int({ min: 0, max: 7 })),
      note,
      userId: lembagaUser.id,
    });
    used.add(`${clientId}:${stage}`);
  };

  // Setiap kategori di PLAN berisi >= 8 klien berurutan dan LS dibagi bergiliran
  // (8 LS), jadi LS akun lembaga pasti punya minimal satu klien per kategori.
  const [rejected, ...otherWarning1] = ownCertificate("teguran_1");
  const ownClientIds = new Set(clients.filter((c) => c.lembagaId === ownLembaga.id).map((c) => c.id));
  const candidates = [
    ...ownCertificate("teguran_2").map((c) => [c.id, "sertifikat", "Sertifikat sudah kami laporkan ke otoritas."]),
    ...ownCertificate("belum_lapor").map((c) => [c.id, "sertifikat", "Laporan sertifikat sudah kami kirim hari ini."]),
    ...surveillanceData
      .filter((s) => ownClientIds.has(s.clientId) && s.status === "terlambat" && !s.conductedAt)
      .map((s) => [s.clientId, `penilikan_${s.sequence}`, "Penilikan sudah dijadwalkan ulang bersama klien."]),
    ...otherWarning1.map((c) => [c.id, "sertifikat", "Keterlambatan lapor disebabkan kendala sistem; laporan sudah terkirim."]),
  ];
  for (const [clientId, stage, note] of candidates.slice(0, 4)) submit(clientId, stage, note);

  if (rejected) {
    submit(rejected.id, "sertifikat", "Sertifikat sudah dilaporkan lewat telepon.");
    const row = resolutions.at(-1);
    row.status = "ditolak";
    row.reviewedById = pengawas.id;
    row.reviewedAt = today;
    row.reviewNote = "Laporan harus tertulis. Lampirkan nomor surat laporan ke otoritas.";
  }

  await prisma.resolution.createMany({ data: resolutions });

  const warnings = await seedWarnings(prisma, { today, admin, pengawas, lembagaList });

  return {
    holidays: HOLIDAYS.length,
    lembaga: lembagaList.length,
    users: users.length,
    clients: clients.length,
    surveillances: surveillanceData.length,
    resolutions: resolutions.length,
    warnings: warnings.length,
  };
}

/**
 * Teguran (rule 5.9) untuk demo. Pelanggaran dihitung dengan rule yang asli,
 * jadi teguran selalu menempel ke pelanggaran aktif. Tanpa faker supaya data
 * lain tidak bergeser.
 * - LS akun lembaga: satu pelanggaran sudah Teguran 1 (dibaca) + Teguran 2 (belum
 *   dibaca), satu lagi Teguran 1 belum dibaca. Jadi akun lembaga punya pemberitahuan.
 * - LS lain: satu pelanggaran sudah Teguran 1 + 2 (tombol Bekukan muncul), dan
 *   dua LS lagi masing-masing Teguran 1 yang sudah dibaca.
 */
async function seedWarnings(prisma, { today, admin, pengawas, lembagaList }) {
  const [clients, holidays] = await Promise.all([
    prisma.client.findMany({
      where: { status: "aktif", issuedAt: { not: null } },
      include: { lembaga: true, surveillances: true, resolutions: true },
      orderBy: { id: "asc" },
    }),
    prisma.holiday.findMany({ select: { date: true } }),
  ]);
  const open = buildViolations({ clients, holidays: holidays.map((h) => h.date), today: toKey(today) })
    .filter((v) => v.nextStep === "teguran_1")
    .sort((a, b) => a.key.localeCompare(b.key));
  const lembagaIdOf = new Map(clients.map((c) => [c.id, c.lembagaId]));
  const byLembaga = (lembagaId) => open.filter((v) => lembagaIdOf.get(v.clientId) === lembagaId);

  const rows = [];
  const warn = (v, level, issuedDaysAgo, readDaysAgo, issuer = pengawas) => {
    rows.push({
      clientId: v.clientId,
      lembagaId: lembagaIdOf.get(v.clientId),
      stage: v.stage,
      level,
      message: defaultWarningMessage({ level, clientName: v.clientName, label: v.label }),
      issuedAt: addDays(today, -issuedDaysAgo),
      issuedById: issuer.id,
      readAt: readDaysAgo === null ? null : addDays(today, -readDaysAgo),
    });
  };

  const own = lembagaList.find((l) => l.code === LEMBAGA[0].code);
  const [ownFirst, ownSecond] = byLembaga(own.id);
  if (ownFirst) {
    warn(ownFirst, "teguran_1", 14, 12);
    warn(ownFirst, "teguran_2", 2, null);
  }
  if (ownSecond) warn(ownSecond, "teguran_1", 1, null, admin);

  const others = lembagaList.filter((l) => l.id !== own.id).sort((a, b) => a.code.localeCompare(b.code));
  const [freezeReady, ...readOnly] = others.map((l) => byLembaga(l.id)[0]).filter(Boolean);
  if (freezeReady) {
    warn(freezeReady, "teguran_1", 30, 28);
    warn(freezeReady, "teguran_2", 15, 14);
  }
  for (const v of readOnly.slice(0, 2)) warn(v, "teguran_1", 7, 6);

  await prisma.warning.createMany({ data: rows });
  return rows;
}
