import { describe, expect, it } from "vitest";
import { inactiveLembagaError, validateClientInput } from "./validate.js";

// Isian form yang sah untuk klien bersertifikat. Tiap test mengubah sebagian.
const VALID = {
  lembagaId: "2",
  name: "  PT Kopi Contoh Jaya ",
  address: "Jl. Contoh No. 1",
  contactPerson: "Budi",
  businessType: "perusahaan",
  scope: "Budidaya kopi arabika",
  province: "Bali",
  farmAreaHa: "120,5",
  productivityTonHa: "1.25",
  contractDate: "2025-01-10",
  audit1Date: "2025-02-10",
  audit2Date: "2025-03-10",
  correctiveDoneDate: "",
  certificateNumber: " SKL-001 ",
  issuedAt: "2025-04-15",
  expiresAt: "2029-04-14",
  certificateReportedAt: "2025-04-30",
  status: "aktif",
};

const utc = (key) => new Date(`${key}T00:00:00.000Z`);

describe("validateClientInput", () => {
  it("isian sah: data dirapikan dan dikonversi", () => {
    const { data, errors } = validateClientInput(VALID);
    expect(errors).toEqual({});
    expect(data).toEqual({
      lembagaId: 2,
      name: "PT Kopi Contoh Jaya",
      address: "Jl. Contoh No. 1",
      contactPerson: "Budi",
      businessType: "perusahaan",
      scope: "Budidaya kopi arabika",
      province: "Bali",
      farmAreaHa: 120.5,
      productivityTonHa: 1.25,
      contractDate: utc("2025-01-10"),
      audit1Date: utc("2025-02-10"),
      audit2Date: utc("2025-03-10"),
      correctiveDoneDate: null,
      certificateNumber: "SKL-001",
      issuedAt: utc("2025-04-15"),
      expiresAt: utc("2029-04-14"),
      certificateReportedAt: utc("2025-04-30"),
      status: "aktif",
    });
  });

  it("kolom wajib kosong menghasilkan pesan per kolom", () => {
    const { data, errors } = validateClientInput({});
    expect(data).toBeNull();
    for (const field of [
      "lembagaId",
      "name",
      "address",
      "contactPerson",
      "businessType",
      "scope",
      "province",
      "farmAreaHa",
      "productivityTonHa",
      "status",
    ]) {
      expect(errors[field], field).toBeTruthy();
    }
  });

  it("enum tidak dikenal ditolak", () => {
    const { errors } = validateClientInput({ ...VALID, businessType: "koperasi", status: "hapus" });
    expect(errors.businessType).toBeTruthy();
    expect(errors.status).toBeTruthy();
  });

  it("angka tidak sah ditolak", () => {
    expect(validateClientInput({ ...VALID, farmAreaHa: "abc" }).errors.farmAreaHa).toBeTruthy();
    expect(validateClientInput({ ...VALID, farmAreaHa: "0" }).errors.farmAreaHa).toBeTruthy();
    expect(validateClientInput({ ...VALID, farmAreaHa: "12.345" }).errors.farmAreaHa).toBeTruthy();
    expect(validateClientInput({ ...VALID, productivityTonHa: "-1" }).errors.productivityTonHa).toBeTruthy();
    expect(validateClientInput({ ...VALID, productivityTonHa: "10000" }).errors.productivityTonHa).toBeTruthy();
  });

  it("tanggal tidak sah ditolak, termasuk 30 Februari", () => {
    expect(validateClientInput({ ...VALID, audit1Date: "10/02/2025" }).errors.audit1Date).toBeTruthy();
    expect(validateClientInput({ ...VALID, audit1Date: "2025-02-30" }).errors.audit1Date).toBeTruthy();
  });

  it("29 Februari tahun kabisat diterima", () => {
    expect(validateClientInput({ ...VALID, audit1Date: "2024-02-29" }).errors).toEqual({});
  });

  it("klien bersertifikat wajib punya nomor, tanggal terbit, dan kedaluwarsa", () => {
    for (const status of ["aktif", "beku", "cabut"]) {
      const { errors } = validateClientInput({
        ...VALID,
        status,
        certificateNumber: "",
        issuedAt: "",
        expiresAt: "",
      });
      expect(errors.certificateNumber, status).toBeTruthy();
      expect(errors.issuedAt, status).toBeTruthy();
      expect(errors.expiresAt, status).toBeTruthy();
    }
  });

  it("klien dalam proses: data sertifikat boleh kosong", () => {
    const { data, errors } = validateClientInput({
      ...VALID,
      status: "proses",
      certificateNumber: "",
      issuedAt: "",
      expiresAt: "",
      certificateReportedAt: "",
    });
    expect(errors).toEqual({});
    expect(data.certificateNumber).toBeNull();
    expect(data.issuedAt).toBeNull();
  });

  it("klien dalam proses tidak boleh sudah punya sertifikat", () => {
    const { errors } = validateClientInput({ ...VALID, status: "proses" });
    expect(errors.status).toBeTruthy();
  });

  it("tanggal kedaluwarsa harus setelah tanggal terbit", () => {
    const { errors } = validateClientInput({ ...VALID, expiresAt: "2025-04-15" });
    expect(errors.expiresAt).toBeTruthy();
  });

  it("tanggal lapor sertifikat tidak boleh sebelum tanggal terbit", () => {
    const { errors } = validateClientInput({ ...VALID, certificateReportedAt: "2025-04-14" });
    expect(errors.certificateReportedAt).toBeTruthy();
  });

  it("teks terlalu panjang ditolak", () => {
    const { errors } = validateClientInput({ ...VALID, name: "x".repeat(201) });
    expect(errors.name).toBeTruthy();
  });
});

describe("inactiveLembagaError", () => {
  const active = { id: 1, isActive: true };
  const inactive = { id: 2, isActive: false };

  it("LS aktif selalu boleh", () => {
    expect(inactiveLembagaError({ lembaga: active, currentLembagaId: null })).toBeNull();
    expect(inactiveLembagaError({ lembaga: active, currentLembagaId: 2 })).toBeNull();
  });

  it("LS nonaktif: klien baru dan klien pindahan ditolak", () => {
    expect(inactiveLembagaError({ lembaga: inactive, currentLembagaId: null })).toMatch(/tidak aktif/);
    expect(inactiveLembagaError({ lembaga: inactive, currentLembagaId: 1 })).toMatch(/tidak aktif/);
  });

  it("LS nonaktif: klien yang sudah di LS itu tetap boleh diperbarui", () => {
    expect(inactiveLembagaError({ lembaga: inactive, currentLembagaId: 2 })).toBeNull();
  });
});
