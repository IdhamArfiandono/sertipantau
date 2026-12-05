// Pemberitahuan sertifikat akan kedaluwarsa (SPEC 6.5) untuk dashboard dan sidebar.
// Penyaringan kandidat di query Prisma (expiringClientsWhere); pengelompokan dan
// label memakai rule 5.7 (lib/rules/expiry.js). Fungsi murni: "hari ini" dioper.
import { clientScopeWhere } from "../auth/permissions.js";
import { addDays } from "../rules/dates.js";
import { EXPIRY_STATUS, EXPIRY_THRESHOLD_DAYS, getClientExpiry } from "../rules/expiry.js";

/**
 * Prisma `where`: klien aktif yang sertifikatnya sudah lewat atau lewat
 * dalam `thresholdDays` hari. Scope role ditaruh paling akhir.
 */
export function expiringClientsWhere(user, today, thresholdDays = EXPIRY_THRESHOLD_DAYS) {
  const limit = new Date(`${addDays(today, thresholdDays)}T00:00:00.000Z`);
  return {
    status: "aktif",
    expiresAt: { not: null, lte: limit },
    ...clientScopeWhere(user),
  };
}

/**
 * Pisahkan menjadi "Segera Kedaluwarsa" dan "Kedaluwarsa", masing-masing
 * urut dari yang paling dekat dengan hari ini. Tiap baris diberi `expiry`.
 */
export function groupExpiringClients(clients, today, thresholdDays = EXPIRY_THRESHOLD_DAYS) {
  const soon = [];
  const expired = [];
  for (const client of clients) {
    const expiry = getClientExpiry(client, today, thresholdDays);
    if (!expiry) continue;
    (expiry.status === EXPIRY_STATUS.EXPIRED ? expired : soon).push({ ...client, expiry });
  }
  soon.sort((a, b) => a.expiry.daysLeft - b.expiry.daysLeft);
  expired.sort((a, b) => b.expiry.daysLeft - a.expiry.daysLeft);
  return { soon, expired };
}
