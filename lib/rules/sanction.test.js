import { describe, expect, it } from "vitest";
import { recommendSanction, SANCTION } from "./sanction.js";

describe("recommendSanction", () => {
  const violation = "2026-11-01";

  it.each([
    ["2026-11-01", SANCTION.WARNING_1], // 0 hari
    ["2026-11-06", SANCTION.WARNING_1], // 5 hari
    ["2026-11-07", SANCTION.WARNING_2], // 6 hari
    ["2026-11-09", SANCTION.WARNING_2], // 8 hari
    ["2026-11-10", SANCTION.SUSPENSION], // 9 hari
    ["2027-06-01", SANCTION.SUSPENSION], // jauh setelahnya
  ])("hari ini %s -> %s", (today, expected) => {
    expect(recommendSanction(violation, today)).toBe(expected);
  });

  it("melewati pergantian tahun", () => {
    expect(recommendSanction("2026-12-30", "2027-01-04")).toBe(SANCTION.WARNING_1); // 5 hari
    expect(recommendSanction("2026-12-30", "2027-01-05")).toBe(SANCTION.WARNING_2); // 6 hari
  });

  it("label sesuai SPEC", () => {
    expect(Object.values(SANCTION)).toEqual(["Teguran 1", "Teguran 2", "Pembekuan"]);
  });
});
