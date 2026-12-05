// Rule 5.9: tangga sanksi per pelanggaran.
// Teguran 1 -> Teguran 2 -> Bekukan. Setelah beku, rule 5.8 yang berlaku
// (beku > 60 hari -> rekomendasi Cabut).
// Tindak lanjut yang sudah disetujui admin menutup kasus di tahap mana pun.
// Fungsi murni: tidak ada tanggal, hanya status dan teguran yang sudah terkirim.

export const SANCTION_STEP = Object.freeze({
  WARNING_1: "teguran_1",
  WARNING_2: "teguran_2",
  FREEZE: "bekukan",
});

export const SANCTION_STEP_LABELS = Object.freeze({
  teguran_1: "Teguran 1",
  teguran_2: "Teguran 2",
  bekukan: "Pembekuan",
});

/**
 * @param {object} args
 * @param {{ status: string } | null} args.resolution tindak lanjut pelanggaran ini
 * @param {{ level: string }[]} args.warnings teguran yang sudah terkirim untuk pelanggaran ini
 * @param {string} args.clientStatus
 * @returns {"teguran_1"|"teguran_2"|"bekukan"|null}
 */
export function nextSanctionStep({ resolution, warnings, clientStatus }) {
  if (resolution?.status === "disetujui") return null;
  if (clientStatus !== "aktif") return null;

  const sent = new Set((warnings ?? []).map((w) => w.level));
  if (!sent.has(SANCTION_STEP.WARNING_1)) return SANCTION_STEP.WARNING_1;
  if (!sent.has(SANCTION_STEP.WARNING_2)) return SANCTION_STEP.WARNING_2;
  return SANCTION_STEP.FREEZE;
}
