import { describe, expect, it } from "vitest";
import {
  PAGE_SIZE,
  buildClientWhere,
  getPagination,
  parseClientFilters,
  parseClientId,
  toQueryString,
} from "./query.js";

const admin = { id: 1, role: "admin", lembagaId: null };
const lembagaUser = { id: 3, role: "lembaga", lembagaId: 5 };

describe("parseClientFilters", () => {
  it("tanpa parameter: tab Aktif, halaman 1, tanpa filter", () => {
    expect(parseClientFilters({})).toEqual({
      status: "aktif",
      q: "",
      lembagaId: null,
      province: "",
      businessType: "",
      page: 1,
    });
  });

  it("membaca semua parameter yang sah", () => {
    expect(
      parseClientFilters({
        status: "beku",
        q: "  kopi  ",
        lembaga: "3",
        province: "Bali",
        type: "kelompok_tani",
        page: "4",
      }),
    ).toEqual({
      status: "beku",
      q: "kopi",
      lembagaId: 3,
      province: "Bali",
      businessType: "kelompok_tani",
      page: 4,
    });
  });

  it("nilai enum yang tidak dikenal diabaikan (Prisma akan error kalau diteruskan)", () => {
    const f = parseClientFilters({ status: "hapus", type: "koperasi" });
    expect(f.status).toBe("aktif");
    expect(f.businessType).toBe("");
  });

  it("angka tidak sah: lembaga diabaikan, halaman kembali ke 1", () => {
    for (const bad of ["abc", "0", "-2", "1.5", "2abc"]) {
      const f = parseClientFilters({ lembaga: bad, page: bad });
      expect(f.lembagaId).toBeNull();
      expect(f.page).toBe(1);
    }
  });

  it("parameter berulang (?q=a&q=b): pakai yang pertama", () => {
    expect(parseClientFilters({ q: ["a", "b"] }).q).toBe("a");
  });

  it("search dipotong maksimal 100 karakter", () => {
    expect(parseClientFilters({ q: "x".repeat(300) }).q).toHaveLength(100);
  });
});

describe("buildClientWhere", () => {
  it("admin: hanya status bila tidak ada filter lain", () => {
    expect(buildClientWhere(parseClientFilters({}), admin)).toEqual({ status: "aktif" });
  });

  it("semua filter diterjemahkan ke where Prisma", () => {
    const filters = parseClientFilters({
      status: "proses",
      q: "Tani",
      lembaga: "2",
      province: "Aceh",
      type: "perusahaan",
    });
    expect(buildClientWhere(filters, admin)).toEqual({
      status: "proses",
      name: { contains: "Tani", mode: "insensitive" },
      lembagaId: 2,
      province: "Aceh",
      businessType: "perusahaan",
    });
  });

  it("status bisa dilepas (untuk menghitung jumlah per tab)", () => {
    const where = buildClientWhere(parseClientFilters({ status: "beku" }), admin, { withStatus: false });
    expect(where).not.toHaveProperty("status");
  });

  it("akun lembaga selalu dibatasi ke LS miliknya", () => {
    expect(buildClientWhere(parseClientFilters({}), lembagaUser).lembagaId).toBe(5);
  });

  it("akun lembaga tidak bisa melihat LS lain lewat ?lembaga=", () => {
    const where = buildClientWhere(parseClientFilters({ lembaga: "2" }), lembagaUser);
    expect(where.lembagaId).toBe(5);
  });

  it("akun lembaga tanpa lembagaId ditolak (fail closed)", () => {
    expect(() => buildClientWhere(parseClientFilters({}), { role: "lembaga", lembagaId: null })).toThrow();
  });
});

describe("getPagination", () => {
  it("halaman pertama", () => {
    expect(getPagination(1, 45)).toEqual({ page: 1, totalPages: 3, skip: 0, take: PAGE_SIZE });
  });

  it("halaman tengah", () => {
    expect(getPagination(2, 45, 20)).toEqual({ page: 2, totalPages: 3, skip: 20, take: 20 });
  });

  it("halaman melebihi jumlah: dipindah ke halaman terakhir", () => {
    expect(getPagination(99, 45, 20)).toEqual({ page: 3, totalPages: 3, skip: 40, take: 20 });
  });

  it("data kosong tetap 1 halaman", () => {
    expect(getPagination(5, 0, 20)).toEqual({ page: 1, totalPages: 1, skip: 0, take: 20 });
  });
});

describe("toQueryString", () => {
  it("hanya menulis filter yang terisi, halaman 1 tidak ditulis", () => {
    const filters = parseClientFilters({ status: "beku", q: "kopi", page: "1" });
    expect(toQueryString(filters)).toBe("?status=beku&q=kopi");
  });

  it("bisa menimpa sebagian nilai", () => {
    const filters = parseClientFilters({ status: "beku", lembaga: "2", page: "3" });
    expect(toQueryString(filters, { page: 4 })).toBe("?status=beku&lembaga=2&page=4");
    expect(toQueryString(filters, { status: "aktif", page: 1 })).toBe("?status=aktif&lembaga=2");
  });
});

describe("parseClientId", () => {
  it("angka positif diterima", () => {
    expect(parseClientId("1")).toBe(1);
    expect(parseClientId("2147483647")).toBe(2147483647);
  });

  it("selain itu null (mencegah error Prisma)", () => {
    for (const bad of ["0", "-1", "abc", "1.5", "01", "", "2147483648", "99999999999", undefined]) {
      expect(parseClientId(bad)).toBeNull();
    }
  });
});
