import { describe, expect, it } from "vitest";
import { addDays } from "./dates.js";
import { STATUS_ACTION, recommendStatusChange } from "./status.js";

const d = (key) => new Date(`${key}T00:00:00.000Z`);
const TODAY = "2026-12-05";
// Tanggal dihitung dengan addDays, bukan di kepala.
const ago = (days) => addDays(TODAY, -days);

describe("recommendStatusChange (rule 5.8)", () => {
  describe("aktif -> beku: kedaluwarsa lebih dari 30 hari", () => {
    it.each([
      [29, null],
      [30, null],
      [31, 31],
      [400, 400],
    ])("kedaluwarsa %i hari lalu -> %s", (days, expected) => {
      const result = recommendStatusChange({ status: "aktif", expiresAt: ago(days), frozenAt: null }, TODAY);
      if (expected === null) expect(result).toBeNull();
      else expect(result).toEqual({ action: STATUS_ACTION.FREEZE, from: "aktif", to: "beku", days: expected });
    });

    it("kedaluwarsa jauh hari tetap Bekukan dulu, tidak langsung Cabut", () => {
      expect(recommendStatusChange({ status: "aktif", expiresAt: ago(1000), frozenAt: null }, TODAY).to).toBe("beku");
    });

    it("belum kedaluwarsa atau tanpa expiresAt: null", () => {
      expect(recommendStatusChange({ status: "aktif", expiresAt: addDays(TODAY, 10), frozenAt: null }, TODAY)).toBeNull();
      expect(recommendStatusChange({ status: "aktif", expiresAt: null, frozenAt: null }, TODAY)).toBeNull();
    });

    it("menerima Date dari Prisma", () => {
      expect(recommendStatusChange({ status: "aktif", expiresAt: d(ago(45)), frozenAt: null }, TODAY).days).toBe(45);
    });
  });

  describe("beku -> cabut: beku lebih dari 60 hari", () => {
    it.each([
      [59, null],
      [60, null],
      [61, 61],
    ])("beku sejak %i hari lalu -> %s", (days, expected) => {
      const result = recommendStatusChange({ status: "beku", expiresAt: addDays(TODAY, 300), frozenAt: ago(days) }, TODAY);
      if (expected === null) expect(result).toBeNull();
      else expect(result).toEqual({ action: STATUS_ACTION.REVOKE, from: "beku", to: "cabut", days: expected });
    });

    it("tanggal mulai beku tidak diketahui: tidak ada rekomendasi (fail safe)", () => {
      expect(recommendStatusChange({ status: "beku", expiresAt: ago(500), frozenAt: null }, TODAY)).toBeNull();
    });
  });

  it.each(["cabut", "proses", undefined])("status %s: null", (status) => {
    expect(recommendStatusChange({ status, expiresAt: ago(500), frozenAt: ago(500) }, TODAY)).toBeNull();
  });

  it("melewati pergantian tahun", () => {
    // 2026-12-31 + 31 hari = 2027-01-31
    expect(recommendStatusChange({ status: "aktif", expiresAt: "2026-12-31", frozenAt: null }, "2027-01-31").days).toBe(31);
    expect(recommendStatusChange({ status: "aktif", expiresAt: "2026-12-31", frozenAt: null }, "2027-01-30")).toBeNull();
  });
});
