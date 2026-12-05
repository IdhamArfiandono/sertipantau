// Penulisan hasil impor ke database. Menerima `tx` (transaksi Prisma) dari
// pemanggil, jadi file ini tidak membuka koneksi sendiri dan seluruh impor
// tetap satu transaksi: satu kegagalan = tidak ada yang tersimpan.
// Aturannya sama dengan createClient/updateClient (form klien).
import { toDateKey } from "../rules/dates.js";
import { buildSurveillanceSchedule } from "../rules/surveillance.js";
import { nextFrozenAt, startsNewCertificationCycle } from "./status.js";

/** "YYYY-MM-DD" -> Date UTC tengah malam; Date dan null dibiarkan. */
function toDbDate(value) {
  return typeof value === "string" ? new Date(`${value}T00:00:00.000Z`) : value;
}

/** Jadwal penilikan (rule 5.3) dalam bentuk baris database. */
function scheduleRows(data) {
  if (!data.issuedAt) return [];
  return buildSurveillanceSchedule(data.issuedAt, data.businessType).map(({ sequence, targetDate }) => ({
    sequence,
    targetDate: toDbDate(targetDate),
  }));
}

function sameDate(a, b) {
  return (a ? toDateKey(a) : null) === (b ? toDateKey(b) : null);
}

/**
 * Klien baru: satu query untuk klien, satu untuk semua jadwal penilikan.
 * @param {{ data: object }[]} rows baris valid dengan action "create"
 */
export async function createImportedClients(tx, rows, today) {
  if (rows.length === 0) return;
  const clients = rows.map(({ data }) => ({
    ...data,
    frozenAt: toDbDate(nextFrozenAt({ from: null, to: data.status, frozenAt: null, today })),
  }));
  const created = await tx.client.createManyAndReturn({ data: clients, select: { id: true, certificateNumber: true } });
  // Urutan hasil createManyAndReturn tidak dijamin, jadi jadwal penilikan
  // dipasangkan lewat nomor sertifikat (unik), bukan lewat urutan.
  const idByCertificate = new Map(created.map((c) => [c.certificateNumber, c.id]));
  const surveillances = clients.flatMap((client) =>
    client.certificateNumber
      ? scheduleRows(client).map((row) => ({ clientId: idByCertificate.get(client.certificateNumber), ...row }))
      : [],
  );
  if (surveillances.length > 0) await tx.surveillance.createMany({ data: surveillances });
}

/**
 * Klien yang diperbarui. Satu klien beberapa query, jadi hanya baris yang
 * benar-benar berubah yang dikirim ke sini.
 * @param {{ clientId: number, data: object }[]} rows baris valid dengan action "update"
 * @param {Map<number, object>} existingById data klien sebelum impor (status, frozenAt, issuedAt, businessType)
 */
export async function updateImportedClients(tx, rows, existingById, today) {
  for (const { clientId, data } of rows) {
    const current = existingById.get(clientId);
    const frozenAt = toDbDate(nextFrozenAt({ from: current.status, to: data.status, frozenAt: current.frozenAt, today }));
    // Status lama ikut di WHERE: jika diubah orang lain sejak pratinjau, update
    // gagal (P2025) dan seluruh impor dibatalkan.
    await tx.client.update({ where: { id: clientId, status: current.status }, data: { ...data, frozenAt } });

    // Sertifikasi ulang: riwayat sanksi sertifikat lama tidak dibawa ke sertifikat baru.
    if (startsNewCertificationCycle(current.status, data.status)) {
      await tx.resolution.deleteMany({ where: { clientId } });
      await tx.warning.deleteMany({ where: { clientId } });
    }

    // Jadwal penilikan hanya disentuh jika dasarnya berubah. upsert per urutan
    // menjaga tanggal pelaksanaan/lapor yang sudah tercatat.
    if (!sameDate(current.issuedAt, data.issuedAt) || current.businessType !== data.businessType) {
      const schedule = scheduleRows(data);
      await tx.surveillance.deleteMany({ where: { clientId, sequence: { gt: schedule.length } } });
      for (const row of schedule) {
        await tx.surveillance.upsert({
          where: { clientId_sequence: { clientId, sequence: row.sequence } },
          create: { clientId, ...row },
          update: { targetDate: row.targetDate },
        });
      }
    }
  }
}
