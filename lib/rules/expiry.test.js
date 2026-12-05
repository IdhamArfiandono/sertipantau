import { describe, expect, it } from "vitest";
import { EXPIRY_STATUS, getClientExpiry, getExpiryStatus } from "./expiry.js";

const d = (key) => new Date(`${key}T00:00:00.000Z`);

describe("getExpiryStatus (rule 5.7)", () => {
  const today = "2026-12-05";

  it("tanpa tanggal kedaluwarsa: null", () => {
    expect(getExpiryStatus(null, today)).toBeNull();
    expect(getExpiryStatus(undefined, today)).toBeNull();
  });

  it("masih lama (lebih dari 90 hari): null", () => {
    expect(getExpiryStatus("2027-03-06", today)).toBeNull(); // 91 hari
  });

  it.each([
    ["2027-03-06", null], // 91 hari
    ["2027-03-05", 90], // tepat 90 hari: masih termasuk
    ["2026-12-06", 1],
    ["2026-12-05", 0], // kedaluwarsa hari ini: belum lewat
  ])("kedaluwarsa %s -> sisa %s hari", (expiresAt, daysLeft) => {
    const result = getExpiryStatus(expiresAt, today);
    if (daysLeft === null) expect(result).toBeNull();
    else expect(result).toEqual({ status: EXPIRY_STATUS.SOON, label: `Segera Kedaluwarsa (${daysLeft} hari)`, daysLeft });
  });

  it("sudah lewat: Kedaluwarsa, daysLeft negatif", () => {
    expect(getExpiryStatus("2026-12-04", today)).toEqual({ status: EXPIRY_STATUS.EXPIRED, label: "Kedaluwarsa", daysLeft: -1 });
    expect(getExpiryStatus(d("2025-12-05"), today).daysLeft).toBe(-365);
  });

  it("menerima Date dari Prisma", () => {
    expect(getExpiryStatus(d("2026-12-20"), today).daysLeft).toBe(15);
  });

  it("ambang bisa diubah", () => {
    expect(getExpiryStatus("2026-12-20", today, 10)).toBeNull();
    expect(getExpiryStatus("2026-12-15", today, 10).daysLeft).toBe(10);
  });

  it("melewati pergantian tahun dan tahun kabisat", () => {
    expect(getExpiryStatus("2027-01-01", "2026-12-31").daysLeft).toBe(1);
    expect(getExpiryStatus("2028-03-01", "2028-02-28").daysLeft).toBe(2); // 29 Feb 2028 ada
  });
});

describe("getClientExpiry", () => {
  const today = "2026-12-05";

  it("hanya klien aktif", () => {
    expect(getClientExpiry({ status: "aktif", expiresAt: d("2026-12-20") }, today).daysLeft).toBe(15);
    for (const status of ["beku", "cabut", "proses"]) {
      expect(getClientExpiry({ status, expiresAt: d("2026-12-01") }, today)).toBeNull();
    }
  });

  it("klien aktif tanpa expiresAt: null", () => {
    expect(getClientExpiry({ status: "aktif", expiresAt: null }, today)).toBeNull();
  });
});
