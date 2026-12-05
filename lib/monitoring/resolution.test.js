import { describe, expect, it } from "vitest";
import {
  FOLLOW_UP,
  RESOLUTION_STATUS,
  getFollowUpStatus,
  isValidStage,
  isViolationActive,
  planReview,
  planSubmission,
  toResolutionView,
  validateResolutionInput,
} from "./resolution.js";

const d = (key) => new Date(`${key}T00:00:00.000Z`);
const TODAY = "2026-12-05";

describe("toResolutionView", () => {
  it("null jika belum ada baris", () => {
    expect(toResolutionView(null)).toBeNull();
    expect(toResolutionView(undefined)).toBeNull();
  });

  it("mengubah tanggal menjadi YYYY-MM-DD dan membawa status serta nama user", () => {
    const row = {
      id: 7,
      stage: "sertifikat",
      status: "ditolak",
      resolvedAt: d("2026-11-20"),
      note: "Laporan dikirim",
      reviewNote: "Lampiran kurang",
      reviewedAt: d("2026-11-22"),
      userId: 3,
      user: { username: "lembaga" },
      reviewedBy: { username: "admin" },
    };
    expect(toResolutionView(row)).toEqual({
      id: 7,
      status: "ditolak",
      resolvedAt: "2026-11-20",
      note: "Laporan dikirim",
      reviewNote: "Lampiran kurang",
      reviewedAt: "2026-11-22",
      submittedById: 3,
      submittedBy: "lembaga",
      reviewedBy: "admin",
    });
  });

  it("kolom opsional yang tidak dipilih menjadi null", () => {
    const view = toResolutionView({ id: 1, status: "diajukan", resolvedAt: d("2026-11-20"), note: "x" });
    expect(view).toMatchObject({
      reviewNote: null,
      reviewedAt: null,
      submittedById: null,
      submittedBy: null,
      reviewedBy: null,
    });
  });
});

describe("getFollowUpStatus dan isViolationActive (SPEC 5.6)", () => {
  it.each([
    [null, FOLLOW_UP.NONE, true],
    [{ status: "diajukan" }, FOLLOW_UP.PENDING, true],
    [{ status: "ditolak" }, FOLLOW_UP.REJECTED, true],
    [{ status: "disetujui" }, FOLLOW_UP.DONE, false],
  ])("%o -> %s, aktif=%s", (resolution, followUp, active) => {
    expect(getFollowUpStatus(resolution)).toBe(followUp);
    expect(isViolationActive(resolution)).toBe(active);
  });
});

describe("isValidStage", () => {
  it.each(["sertifikat", "penilikan_1", "penilikan_4"])("%s sah", (stage) => {
    expect(isValidStage(stage)).toBe(true);
  });

  it.each(["", "penilikan_0", "penilikan_5", "penilikan_1x", "SERTIFIKAT", null, 3])("%s tidak sah", (stage) => {
    expect(isValidStage(stage)).toBe(false);
  });
});

describe("validateResolutionInput", () => {
  it("menerima tanggal hari ini atau sebelumnya dan catatan", () => {
    expect(validateResolutionInput({ resolvedAt: "2026-12-05", note: "  Teguran dikirim  " }, TODAY)).toEqual({
      data: { resolvedAt: "2026-12-05", note: "Teguran dikirim" },
      errors: {},
    });
  });

  it("menolak tanggal kosong, rusak, atau di masa depan", () => {
    expect(validateResolutionInput({ resolvedAt: "", note: "x" }, TODAY).errors.resolvedAt).toBeTruthy();
    expect(validateResolutionInput({ resolvedAt: "2026-02-30", note: "x" }, TODAY).errors.resolvedAt).toBeTruthy();
    expect(validateResolutionInput({ resolvedAt: "2026-12-06", note: "x" }, TODAY).errors.resolvedAt).toBeTruthy();
  });

  it("menolak catatan kosong atau terlalu panjang", () => {
    expect(validateResolutionInput({ resolvedAt: TODAY, note: "   " }, TODAY).errors.note).toBeTruthy();
    expect(validateResolutionInput({ resolvedAt: TODAY, note: "a".repeat(501) }, TODAY).errors.note).toBeTruthy();
  });

  it("data null jika ada error", () => {
    expect(validateResolutionInput({ resolvedAt: "", note: "" }, TODAY).data).toBeNull();
  });
});

describe("planSubmission", () => {
  const input = { resolvedAt: "2026-12-01", note: "Laporan sudah dikirim" };

  it("lembaga tanpa baris lama: buat baris baru berstatus diajukan", () => {
    const plan = planSubmission({ existing: null, role: "lembaga", userId: 3, input, today: TODAY });
    expect(plan).toEqual({
      mode: "create",
      data: {
        status: RESOLUTION_STATUS.SUBMITTED,
        resolvedAt: "2026-12-01",
        note: "Laporan sudah dikirim",
        userId: 3,
        reviewedById: null,
        reviewedAt: null,
        reviewNote: null,
      },
    });
  });

  it("admin langsung menandai: disetujui, admin sekaligus peninjau", () => {
    const plan = planSubmission({ existing: null, role: "admin", userId: 1, input, today: TODAY });
    expect(plan.data).toMatchObject({
      status: RESOLUTION_STATUS.APPROVED,
      userId: 1,
      reviewedById: 1,
      reviewedAt: TODAY,
    });
  });

  it("pengajuan yang ditolak boleh diajukan ulang; catatan penolakan dikosongkan", () => {
    const existing = { id: 9, status: "ditolak", reviewNote: "Kurang bukti", reviewedById: 1 };
    const plan = planSubmission({ existing, role: "lembaga", userId: 3, input, today: TODAY });
    expect(plan.mode).toBe("update");
    expect(plan.id).toBe(9);
    expect(plan.data).toMatchObject({ status: "diajukan", reviewNote: null, reviewedById: null, reviewedAt: null });
  });

  it.each(["diajukan", "disetujui"])("menolak jika status lama %s", (status) => {
    const plan = planSubmission({ existing: { id: 9, status }, role: "admin", userId: 1, input, today: TODAY });
    expect(plan.error).toBeTruthy();
  });

  it("pengawas (murni penilai) atau role tidak dikenal ditolak", () => {
    expect(planSubmission({ existing: null, role: "pengawas", userId: 2, input, today: TODAY }).error).toBeTruthy();
    expect(planSubmission({ existing: null, role: undefined, userId: 3, input, today: TODAY }).error).toBeTruthy();
  });
});

describe("planReview", () => {
  const pending = { id: 9, status: "diajukan", userId: 3 };

  it("admin menyetujui pengajuan", () => {
    expect(planReview({ existing: pending, role: "admin", userId: 1, decision: "approve", today: TODAY })).toEqual({
      id: 9,
      data: { status: "disetujui", reviewedById: 1, reviewedAt: TODAY, reviewNote: null },
    });
  });

  it("admin menolak dengan alasan", () => {
    const plan = planReview({
      existing: pending,
      role: "admin",
      userId: 1,
      decision: "reject",
      reviewNote: "  Lampiran kurang ",
      today: TODAY,
    });
    expect(plan.data).toEqual({ status: "ditolak", reviewedById: 1, reviewedAt: TODAY, reviewNote: "Lampiran kurang" });
  });

  it("menolak tanpa alasan tidak boleh", () => {
    const plan = planReview({ existing: pending, role: "admin", userId: 1, decision: "reject", reviewNote: " ", today: TODAY });
    expect(plan.errors.reviewNote).toBeTruthy();
  });

  it("pengawas menyetujui pengajuan lembaga", () => {
    const plan = planReview({ existing: pending, role: "pengawas", userId: 2, decision: "approve", today: TODAY });
    expect(plan.data).toMatchObject({ status: "disetujui", reviewedById: 2 });
  });

  it("lembaga tidak boleh meninjau", () => {
    expect(planReview({ existing: pending, role: "lembaga", userId: 3, decision: "approve", today: TODAY }).error).toBeTruthy();
  });

  it("pengaju tidak boleh meninjau pengajuannya sendiri", () => {
    const own = { id: 9, status: "diajukan", userId: 2 };
    expect(planReview({ existing: own, role: "pengawas", userId: 2, decision: "approve", today: TODAY }).error).toBeTruthy();
    expect(planReview({ existing: own, role: "pengawas", userId: 2, decision: "reject", reviewNote: "x", today: TODAY }).error)
      .toBeTruthy();
  });

  it.each([null, { id: 9, status: "disetujui" }, { id: 9, status: "ditolak" }])(
    "hanya pengajuan berstatus diajukan yang bisa ditinjau: %o",
    (existing) => {
      expect(planReview({ existing, role: "admin", userId: 1, decision: "approve", today: TODAY }).error).toBeTruthy();
    },
  );

  it("keputusan tidak dikenal ditolak", () => {
    expect(planReview({ existing: pending, role: "admin", userId: 1, decision: "hapus", today: TODAY }).error).toBeTruthy();
  });
});
