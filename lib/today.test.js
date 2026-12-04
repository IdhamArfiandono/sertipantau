import { describe, expect, it } from "vitest";
import { todayKey } from "./today.js";

describe("todayKey", () => {
  it("memakai tanggal di Jakarta (UTC+7), bukan UTC", () => {
    // 4 Des 2026 pukul 20:00 UTC = 5 Des 2026 pukul 03:00 WIB
    expect(todayKey(new Date("2026-12-04T20:00:00Z"))).toBe("2026-12-05");
    expect(todayKey(new Date("2026-12-04T16:59:59Z"))).toBe("2026-12-04");
  });
});
