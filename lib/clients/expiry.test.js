import { describe, expect, it } from "vitest";
import { expiringClientsWhere, groupExpiringClients } from "./expiry.js";

const d = (key) => new Date(`${key}T00:00:00.000Z`);
const TODAY = "2026-12-05";

describe("expiringClientsWhere", () => {
  it("klien aktif dengan expiresAt sampai hari ini + 90 hari", () => {
    expect(expiringClientsWhere({ role: "admin" }, TODAY)).toEqual({
      status: "aktif",
      expiresAt: { not: null, lte: d("2027-03-05") },
    });
  });

  it("akun lembaga dibatasi ke LS-nya", () => {
    expect(expiringClientsWhere({ role: "lembaga", lembagaId: 4 }, TODAY).lembagaId).toBe(4);
  });

  it("akun lembaga tanpa LS ditolak (fail closed)", () => {
    expect(() => expiringClientsWhere({ role: "lembaga", lembagaId: null }, TODAY)).toThrow();
  });
});

describe("groupExpiringClients", () => {
  const rows = [
    { id: 1, status: "aktif", expiresAt: d("2026-11-01") },
    { id: 2, status: "aktif", expiresAt: d("2027-01-10") },
    { id: 3, status: "aktif", expiresAt: d("2026-12-04") },
    { id: 4, status: "aktif", expiresAt: d("2026-12-20") },
    { id: 5, status: "aktif", expiresAt: d("2027-06-01") }, // > 90 hari: diabaikan
    { id: 6, status: "beku", expiresAt: d("2026-12-10") }, // bukan aktif: diabaikan
  ];

  it("memisahkan Segera Kedaluwarsa dan Kedaluwarsa, urut dari yang paling dekat dengan hari ini", () => {
    const { soon, expired } = groupExpiringClients(rows, TODAY);
    expect(soon.map((c) => c.id)).toEqual([4, 2]);
    expect(expired.map((c) => c.id)).toEqual([3, 1]);
    expect(soon[0].expiry).toMatchObject({ daysLeft: 15 });
    expect(expired[0].expiry).toMatchObject({ label: "Kedaluwarsa", daysLeft: -1 });
  });

  it("daftar kosong", () => {
    expect(groupExpiringClients([], TODAY)).toEqual({ soon: [], expired: [] });
  });
});
