import { describe, expect, it } from "vitest";
import {
  checkStatusTransition,
  nextFrozenAt,
  startsNewCertificationCycle,
  statusRecommendationWhere,
} from "./status.js";

const d = (key) => new Date(`${key}T00:00:00.000Z`);
const TODAY = "2026-12-05";

describe("checkStatusTransition", () => {
  it.each(["aktif", "beku"])("cabut -> %s ditolak (harus sertifikasi ulang)", (to) => {
    expect(checkStatusTransition({ from: "cabut", to, expiresAt: d("2030-01-01"), today: TODAY })).toMatch(/Dalam Proses/);
  });

  it.each(["cabut", "proses"])("cabut -> %s boleh", (to) => {
    expect(checkStatusTransition({ from: "cabut", to, expiresAt: null, today: TODAY })).toBeNull();
  });

  it("beku -> aktif butuh tanggal kedaluwarsa yang belum lewat", () => {
    expect(checkStatusTransition({ from: "beku", to: "aktif", expiresAt: d("2026-12-04"), today: TODAY })).toMatch(/kedaluwarsa/);
    expect(checkStatusTransition({ from: "beku", to: "aktif", expiresAt: d("2026-12-05"), today: TODAY })).toBeNull();
    expect(checkStatusTransition({ from: "beku", to: "aktif", expiresAt: d("2031-01-01"), today: TODAY })).toBeNull();
  });

  it("klien baru (from null) dan perubahan lain tidak dibatasi", () => {
    expect(checkStatusTransition({ from: null, to: "beku", expiresAt: d("2020-01-01"), today: TODAY })).toBeNull();
    expect(checkStatusTransition({ from: "aktif", to: "beku", expiresAt: null, today: TODAY })).toBeNull();
    expect(checkStatusTransition({ from: "aktif", to: "aktif", expiresAt: d("2020-01-01"), today: TODAY })).toBeNull();
  });
});

describe("nextFrozenAt", () => {
  it("masuk beku dari status lain (atau klien baru): hari ini", () => {
    expect(nextFrozenAt({ from: "aktif", to: "beku", frozenAt: null, today: TODAY })).toBe(TODAY);
    expect(nextFrozenAt({ from: null, to: "beku", frozenAt: null, today: TODAY })).toBe(TODAY);
  });

  it("tetap beku: tanggal lama dipertahankan (termasuk null)", () => {
    expect(nextFrozenAt({ from: "beku", to: "beku", frozenAt: d("2026-11-01"), today: TODAY })).toEqual(d("2026-11-01"));
    expect(nextFrozenAt({ from: "beku", to: "beku", frozenAt: null, today: TODAY })).toBeNull();
  });

  it.each(["aktif", "cabut", "proses"])("keluar dari beku ke %s: dikosongkan", (to) => {
    expect(nextFrozenAt({ from: "beku", to, frozenAt: d("2026-11-01"), today: TODAY })).toBeNull();
  });
});

describe("startsNewCertificationCycle", () => {
  it("hanya cabut -> proses (siklus sertifikasi baru)", () => {
    expect(startsNewCertificationCycle("cabut", "proses")).toBe(true);
    expect(startsNewCertificationCycle("cabut", "cabut")).toBe(false);
    expect(startsNewCertificationCycle("aktif", "proses")).toBe(false);
  });
});

describe("statusRecommendationWhere", () => {
  it("kandidat: aktif kedaluwarsa > 30 hari atau beku > 60 hari", () => {
    expect(statusRecommendationWhere({ role: "admin" }, TODAY)).toEqual({
      OR: [
        { status: "aktif", expiresAt: { lt: d("2026-11-05") } },
        { status: "beku", frozenAt: { lt: d("2026-10-06") } },
      ],
    });
  });

  it("akun lembaga dibatasi ke LS-nya", () => {
    expect(statusRecommendationWhere({ role: "lembaga", lembagaId: 4 }, TODAY).lembagaId).toBe(4);
  });
});
