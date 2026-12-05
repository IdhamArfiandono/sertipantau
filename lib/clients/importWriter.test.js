import { describe, expect, it } from "vitest";
import { createImportedClients, updateImportedClients } from "./importWriter.js";

const TODAY = "2026-12-05";
const utc = (y, m, d) => new Date(Date.UTC(y, m - 1, d));

/** Transaksi palsu: mencatat setiap panggilan "model.method" beserta argumennya. */
function fakeTx({ created = [] } = {}) {
  const calls = [];
  const model = (name) =>
    new Proxy(
      {},
      {
        get: (_, method) => async (args) => {
          calls.push({ call: `${name}.${String(method)}`, args });
          return method === "createManyAndReturn" ? created : {};
        },
      },
    );
  return { calls, tx: { client: model("client"), surveillance: model("surveillance"), resolution: model("resolution"), warning: model("warning") } };
}

const DATA = {
  lembagaId: 81,
  name: "PT Kopi Contoh",
  businessType: "perusahaan",
  status: "aktif",
  certificateNumber: "SKL-1",
  issuedAt: utc(2025, 3, 1),
  expiresAt: utc(2030, 2, 28),
};
const CURRENT = { id: 10, status: "aktif", frozenAt: null, issuedAt: utc(2025, 3, 1), businessType: "perusahaan" };

describe("createImportedClients", () => {
  it("jadwal penilikan dipasangkan lewat nomor sertifikat, bukan urutan hasil", async () => {
    const created = [
      { id: 2, certificateNumber: "SKL-2" },
      { id: 1, certificateNumber: "SKL-1" },
    ];
    const { tx, calls } = fakeTx({ created });
    await createImportedClients(tx, [{ data: DATA }, { data: { ...DATA, certificateNumber: "SKL-2", businessType: "kelompok_tani" } }], TODAY);
    const rows = calls.find((c) => c.call === "surveillance.createMany").args.data;
    expect(rows.filter((r) => r.clientId === 1)).toHaveLength(4); // perusahaan: 4 penilikan
    expect(rows.filter((r) => r.clientId === 2)).toHaveLength(2); // kelompok tani: 2 penilikan
  });

  it("klien baru berstatus beku mendapat frozenAt hari ini", async () => {
    const { tx, calls } = fakeTx({ created: [{ id: 1, certificateNumber: "SKL-1" }] });
    await createImportedClients(tx, [{ data: { ...DATA, status: "beku" } }], TODAY);
    expect(calls[0].args.data[0].frozenAt).toEqual(utc(2026, 12, 5));
  });
});

describe("updateImportedClients", () => {
  const run = async (data, current = CURRENT) => {
    const { tx, calls } = fakeTx();
    await updateImportedClients(tx, [{ clientId: 10, data }], new Map([[10, current]]), TODAY);
    return calls.map((c) => c.call);
  };

  it("update memakai status lama di WHERE (perubahan bersamaan terdeteksi)", async () => {
    const { tx, calls } = fakeTx();
    await updateImportedClients(tx, [{ clientId: 10, data: DATA }], new Map([[10, CURRENT]]), TODAY);
    expect(calls[0]).toMatchObject({ call: "client.update", args: { where: { id: 10, status: "aktif" } } });
  });

  it("tanggal terbit dan jenis usaha sama: jadwal penilikan tidak disentuh", async () => {
    expect(await run({ ...DATA, province: "Bali" })).toEqual(["client.update"]);
  });

  it("tanggal terbit berubah: jadwal disinkronkan", async () => {
    const calls = await run({ ...DATA, issuedAt: utc(2025, 6, 15) });
    expect(calls).toContain("surveillance.deleteMany");
    expect(calls.filter((c) => c === "surveillance.upsert")).toHaveLength(4);
  });

  it("cabut -> dalam proses: tindak lanjut dan teguran lama dihapus", async () => {
    const proses = { ...DATA, status: "proses", certificateNumber: null, issuedAt: null, expiresAt: null };
    const calls = await run(proses, { ...CURRENT, status: "cabut" });
    expect(calls).toEqual(expect.arrayContaining(["resolution.deleteMany", "warning.deleteMany"]));
  });
});
