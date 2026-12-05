import { describe, expect, it } from "vitest";
import { GAP, pageItems } from "./pagination.js";

describe("pageItems", () => {
  it("satu halaman: hanya [1]", () => {
    expect(pageItems(1, 1)).toEqual([1]);
  });

  it("halaman sedikit: semua nomor tampil tanpa celah", () => {
    expect(pageItems(1, 5)).toEqual([1, 2, 3, 4, 5]);
    expect(pageItems(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7]);
  });

  it("di awal: celah sebelum halaman terakhir", () => {
    expect(pageItems(1, 20)).toEqual([1, 2, 3, 4, 5, GAP, 20]);
  });

  it("di tengah: halaman pertama, sekitar halaman aktif, halaman terakhir", () => {
    expect(pageItems(10, 20)).toEqual([1, GAP, 9, 10, 11, GAP, 20]);
  });

  it("di akhir: celah setelah halaman pertama", () => {
    expect(pageItems(20, 20)).toEqual([1, GAP, 16, 17, 18, 19, 20]);
  });

  it("celah yang hanya menyembunyikan satu halaman diganti nomornya", () => {
    // [1, …, 3, 4, 5, …] akan menyembunyikan halaman 2 saja: tampilkan 2.
    expect(pageItems(4, 20)).toEqual([1, 2, 3, 4, 5, GAP, 20]);
    expect(pageItems(17, 20)).toEqual([1, GAP, 16, 17, 18, 19, 20]);
  });

  it("jumlah item selalu tetap (maks 7) supaya tombol tidak bergeser", () => {
    for (let p = 1; p <= 30; p++) expect(pageItems(p, 30)).toHaveLength(7);
  });

  it("halaman di luar batas dijepit ke 1..total", () => {
    expect(pageItems(0, 3)).toEqual([1, 2, 3]);
    expect(pageItems(99, 20)).toEqual(pageItems(20, 20));
    expect(pageItems(1, 0)).toEqual([1]);
  });
});
