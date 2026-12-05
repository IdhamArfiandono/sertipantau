import { describe, expect, it } from "vitest";
import {
  defaultWarningMessage,
  notificationsWhere,
  stageLabel,
  toWarningView,
  validateWarningMessage,
} from "./warnings.js";

const d = (key) => new Date(`${key}T00:00:00.000Z`);

describe("notificationsWhere (otorisasi pemberitahuan)", () => {
  const lembaga = { role: "lembaga", lembagaId: 4 };

  it("akun lembaga selalu dibatasi ke LS-nya", () => {
    expect(notificationsWhere(lembaga)).toEqual({ lembagaId: 4 });
    expect(notificationsWhere(lembaga, { unreadOnly: true })).toEqual({ readAt: null, lembagaId: 4 });
  });

  it("filter tambahan tidak bisa menimpa LS milik akun lembaga", () => {
    expect(notificationsWhere(lembaga, { extra: { lembagaId: 9 } }).lembagaId).toBe(4);
    expect(notificationsWhere(lembaga, { extra: { id: 7, lembagaId: 9 } })).toEqual({ id: 7, lembagaId: 4 });
  });

  it("akun lembaga tanpa LS ditolak (fail closed)", () => {
    expect(() => notificationsWhere({ role: "lembaga", lembagaId: null })).toThrow();
    expect(() => notificationsWhere(null)).toThrow();
  });
});

describe("validateWarningMessage", () => {
  it("dipangkas dan wajib diisi", () => {
    expect(validateWarningMessage("  Segera lapor  ")).toEqual({ message: "Segera lapor" });
    expect(validateWarningMessage("   ").error).toBeTruthy();
    expect(validateWarningMessage(undefined).error).toBeTruthy();
  });

  it("maksimal 1000 karakter", () => {
    expect(validateWarningMessage("a".repeat(1000)).message).toHaveLength(1000);
    expect(validateWarningMessage("a".repeat(1001)).error).toBeTruthy();
  });
});

describe("defaultWarningMessage", () => {
  it("menyebut level, klien, dan pelanggaran", () => {
    const text = defaultWarningMessage({ level: "teguran_2", clientName: "PT Kopi A", label: "Belum Lapor Sertifikat" });
    expect(text).toContain("Teguran 2");
    expect(text).toContain("PT Kopi A");
    expect(text).toContain("Belum Lapor Sertifikat");
  });
});

describe("stageLabel", () => {
  it("nama tahapan untuk UI", () => {
    expect(stageLabel("sertifikat")).toBe("Pelaporan sertifikat");
    expect(stageLabel("penilikan_3")).toBe("Penilikan 3");
  });
});

describe("toWarningView", () => {
  it("tanggal menjadi YYYY-MM-DD", () => {
    expect(
      toWarningView({
        id: 3,
        stage: "sertifikat",
        level: "teguran_1",
        message: "x",
        issuedAt: d("2026-12-01"),
        readAt: null,
        issuedBy: { username: "pengawas" },
      }),
    ).toEqual({
      id: 3,
      stage: "sertifikat",
      level: "teguran_1",
      levelLabel: "Teguran 1",
      message: "x",
      issuedAt: "2026-12-01",
      readAt: null,
      issuedBy: "pengawas",
    });
  });
});
