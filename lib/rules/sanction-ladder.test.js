import { describe, expect, it } from "vitest";
import { SANCTION_STEP, nextSanctionStep } from "./sanction-ladder.js";

const step = (overrides) =>
  nextSanctionStep({ resolution: null, warnings: [], clientStatus: "aktif", ...overrides });

describe("nextSanctionStep (rule 5.9)", () => {
  it("belum ada teguran: Teguran 1", () => {
    expect(step({})).toBe(SANCTION_STEP.WARNING_1);
  });

  it("sudah Teguran 1: Teguran 2", () => {
    expect(step({ warnings: [{ level: "teguran_1" }] })).toBe(SANCTION_STEP.WARNING_2);
  });

  it("sudah Teguran 1 dan 2: Bekukan", () => {
    expect(step({ warnings: [{ level: "teguran_2" }, { level: "teguran_1" }] })).toBe(SANCTION_STEP.FREEZE);
  });

  it("tindak lanjut disetujui: kasus ditutup di tahap mana pun", () => {
    const approved = { status: "disetujui" };
    expect(step({ resolution: approved })).toBeNull();
    expect(step({ resolution: approved, warnings: [{ level: "teguran_1" }] })).toBeNull();
    expect(step({ resolution: approved, warnings: [{ level: "teguran_1" }, { level: "teguran_2" }] })).toBeNull();
  });

  it.each(["diajukan", "ditolak"])("tindak lanjut %s belum menghentikan tangga sanksi", (status) => {
    expect(step({ resolution: { status } })).toBe(SANCTION_STEP.WARNING_1);
  });

  it.each(["beku", "cabut", "proses"])("klien %s: tidak ada langkah (rule 5.8 yang berlaku)", (clientStatus) => {
    expect(step({ clientStatus, warnings: [{ level: "teguran_1" }, { level: "teguran_2" }] })).toBeNull();
  });

  it("level tidak dikenal diabaikan", () => {
    expect(step({ warnings: [{ level: "lain" }] })).toBe(SANCTION_STEP.WARNING_1);
  });
});
