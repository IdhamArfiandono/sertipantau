import { describe, expect, it } from "vitest";
import { addDays, addMonths, diffInDays, toDateKey } from "./dates.js";

describe("toDateKey", () => {
  it("string YYYY-MM-DD apa adanya", () => {
    expect(toDateKey("2026-03-10")).toBe("2026-03-10");
  });

  it("string ISO dengan jam: ambil bagian tanggal", () => {
    expect(toDateKey("2026-03-10T23:30:00.000Z")).toBe("2026-03-10");
  });

  it("Date dibaca dalam UTC, tidak terpengaruh zona waktu lokal", () => {
    expect(toDateKey(new Date(Date.UTC(2026, 2, 10)))).toBe("2026-03-10");
    expect(toDateKey(new Date("2026-03-10T23:59:59Z"))).toBe("2026-03-10");
  });

  it("null/undefined -> null", () => {
    expect(toDateKey(null)).toBeNull();
    expect(toDateKey(undefined)).toBeNull();
  });

  it("input tidak valid -> error", () => {
    expect(() => toDateKey("bukan tanggal")).toThrow();
    expect(() => toDateKey(new Date("x"))).toThrow();
  });
});

describe("addDays / diffInDays / addMonths", () => {
  it("addDays melewati akhir tahun", () => {
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("diffInDays = b - a", () => {
    expect(diffInDays("2026-04-01", "2026-04-10")).toBe(9);
    expect(diffInDays("2026-04-10", "2026-04-01")).toBe(-9);
    expect(diffInDays("2024-02-28", "2024-03-01")).toBe(2); // kabisat
  });

  it("addMonths memotong ke hari terakhir bulan", () => {
    expect(addMonths("2026-01-31", 1)).toBe("2026-02-28");
    expect(addMonths("2024-01-31", 1)).toBe("2024-02-29");
    expect(addMonths("2026-11-30", 2)).toBe("2027-01-30");
  });
});
