import { describe, expect, it } from "vitest";
import {
  canAccessPath,
  canDeleteClient,
  canTransferClients,
  canEditClient,
  canReviewResolution,
  canSendWarning,
  canSubmitResolution,
  clientScopeWhere,
  isPublicPath,
  safeRedirectPath,
} from "./permissions.js";

describe("isPublicPath", () => {
  it("hanya /login yang publik", () => {
    expect(isPublicPath("/login")).toBe(true);
    expect(isPublicPath("/dashboard")).toBe(false);
    expect(isPublicPath("/loginx")).toBe(false);
  });
});

describe("canAccessPath", () => {
  it.each([
    ["admin", "/dashboard", true],
    ["pengawas", "/dashboard", true],
    ["lembaga", "/dashboard", true],
    ["lembaga", "/clients", true],
    ["lembaga", "/clients/12", true],
    ["admin", "/monitoring", true],
    ["pengawas", "/monitoring", true],
    ["lembaga", "/monitoring", false],
    ["lembaga", "/monitoring/anything", false],
    ["lembaga", "/notifications", true],
    ["admin", "/notifications", false],
    ["pengawas", "/notifications", false],
    ["lembaga", "/clients/new", false],
    ["lembaga", "/clients/12/edit", false],
    ["pengawas", "/clients/new", true],
    ["pengawas", "/clients/12/edit", true],
    ["admin", "/clients/import", true],
    ["admin", "/clients/import/template", true],
    ["admin", "/clients/export", true],
    ["pengawas", "/clients/import", false],
    ["pengawas", "/clients/import/template", false],
    ["pengawas", "/clients/export", false],
    ["lembaga", "/clients/import", false],
    ["lembaga", "/clients/export", false],
    ["pengawas", "/clients/exporter", true], // bukan path export, jatuh ke aturan umum
    ["admin", "/api/demo/reset", true],
    ["pengawas", "/api/demo/reset", false],
    ["lembaga", "/api/demo/reset", false],
  ])("%s -> %s = %s", (role, path, expected) => {
    expect(canAccessPath(role, path)).toBe(expected);
  });

  it("awalan yang mirip tidak ikut tercocokkan", () => {
    // /monitoringx bukan bagian dari /monitoring
    expect(canAccessPath("lembaga", "/monitoringx")).toBe(true);
  });

  it("role tidak dikenal atau kosong selalu ditolak", () => {
    expect(canAccessPath("tamu", "/dashboard")).toBe(false);
    expect(canAccessPath(undefined, "/dashboard")).toBe(false);
  });
});

describe("clientScopeWhere", () => {
  it("admin dan pengawas melihat semua data", () => {
    expect(clientScopeWhere({ role: "admin" })).toEqual({});
    expect(clientScopeWhere({ role: "pengawas" })).toEqual({});
  });

  it("lembaga dibatasi ke lembagaId miliknya", () => {
    expect(clientScopeWhere({ role: "lembaga", lembagaId: 3 })).toEqual({ lembagaId: 3 });
  });

  it("lembaga tanpa lembagaId ditolak (fail closed)", () => {
    expect(() => clientScopeWhere({ role: "lembaga", lembagaId: null })).toThrow();
    expect(() => clientScopeWhere({ role: "lembaga" })).toThrow();
  });

  it("tanpa user atau role tidak dikenal ditolak", () => {
    expect(() => clientScopeWhere(null)).toThrow();
    expect(() => clientScopeWhere({ role: "tamu" })).toThrow();
  });
});

describe("hak ubah data", () => {
  it("edit klien: admin dan pengawas", () => {
    expect(canEditClient("admin")).toBe(true);
    expect(canEditClient("pengawas")).toBe(true);
    expect(canEditClient("lembaga")).toBe(false);
  });

  it("hapus klien: hanya admin", () => {
    expect(canDeleteClient("admin")).toBe(true);
    expect(canDeleteClient("pengawas")).toBe(false);
    expect(canDeleteClient("lembaga")).toBe(false);
  });

  it("export dan impor Excel: hanya admin", () => {
    expect(canTransferClients("admin")).toBe(true);
    expect(canTransferClients("pengawas")).toBe(false);
    expect(canTransferClients("lembaga")).toBe(false);
  });

  it("ajukan tindak lanjut: admin dan pengawas (SPEC bagian 3)", () => {
    expect(canSubmitResolution("admin")).toBe(true);
    expect(canSubmitResolution("pengawas")).toBe(true);
    expect(canSubmitResolution("lembaga")).toBe(false);
    expect(canSubmitResolution(undefined)).toBe(false);
  });

  it("kirim teguran: admin dan pengawas", () => {
    expect(canSendWarning("admin")).toBe(true);
    expect(canSendWarning("pengawas")).toBe(true);
    expect(canSendWarning("lembaga")).toBe(false);
  });

  it("setujui/tolak pengajuan: hanya admin (maker-checker)", () => {
    expect(canReviewResolution("admin")).toBe(true);
    expect(canReviewResolution("pengawas")).toBe(false);
    expect(canReviewResolution("lembaga")).toBe(false);
  });
});

describe("safeRedirectPath", () => {
  it("path internal diterima", () => {
    expect(safeRedirectPath("/clients?status=aktif")).toBe("/clients?status=aktif");
  });

  it("URL lengkap: hanya path-nya yang dipakai, host diabaikan", () => {
    expect(safeRedirectPath("http://localhost:3000/clients?page=2")).toBe("/clients?page=2");
    expect(safeRedirectPath("https://evil.example/clients")).toBe("/clients");
    expect(safeRedirectPath("http://localhost:3000/")).toBe("/dashboard");
  });

  it("URL luar, protocol-relative, atau kosong jatuh ke /dashboard", () => {
    expect(safeRedirectPath("https://evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("javascript:alert(1)")).toBe("/dashboard");
    expect(safeRedirectPath("http://")).toBe("/dashboard");
    expect(safeRedirectPath("http://a b")).toBe("/dashboard");
    expect(safeRedirectPath("//evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("/\\evil.example")).toBe("/dashboard");
    expect(safeRedirectPath("")).toBe("/dashboard");
    expect(safeRedirectPath(null)).toBe("/dashboard");
    expect(safeRedirectPath("/login")).toBe("/dashboard");
  });
});
