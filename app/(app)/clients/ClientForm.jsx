"use client";

// Form tambah/edit klien. Client Component karena memakai useActionState
// untuk menampilkan pesan error dari Server Action tanpa reload halaman.
// Validasi sesungguhnya tetap di server (lib/clients/validate.js).
import Link from "next/link";
import { useActionState } from "react";
import Spinner from "../Spinner";
import { BUSINESS_TYPES, BUSINESS_TYPE_LABELS, CLIENT_STATUSES, CLIENT_STATUS_LABELS } from "@/lib/clients/query";

const inputClass =
  "w-full rounded-md border border-stone-300 px-3 py-1.5 text-sm aria-invalid:border-red-500 aria-invalid:bg-red-50";

function Field({ label, name, error, hint, children }) {
  return (
    <label className="flex flex-col gap-1 text-sm">
      <span className="font-medium text-stone-700">{label}</span>
      {children}
      {hint && !error && <span className="text-xs text-stone-500">{hint}</span>}
      {error && (
        <span id={`${name}-error`} className="text-xs text-red-600">
          {error}
        </span>
      )}
    </label>
  );
}

/**
 * @param {object} props
 * @param {Function} props.action Server Action (createClient atau updateClient yang sudah di-bind)
 * @param {Record<string, string>} props.initialValues semua nilai berupa string
 * @param {{ id: number, name: string }[]} props.lembagaOptions
 * @param {string[]} props.provinceOptions saran isian provinsi
 * @param {string[]} props.scopeOptions saran isian ruang lingkup
 * @param {string} props.cancelHref
 */
export default function ClientForm({ action, initialValues, lembagaOptions, provinceOptions, scopeOptions, cancelHref }) {
  const [state, formAction, pending] = useActionState(action, {});
  // Setelah submit gagal, tampilkan kembali isian terakhir, bukan nilai awal.
  const values = state.values ?? initialValues;
  const errors = state.errors ?? {};

  const props = (name) => ({
    name,
    id: name,
    defaultValue: values[name] ?? "",
    "aria-invalid": errors[name] ? true : undefined,
    "aria-describedby": errors[name] ? `${name}-error` : undefined,
    className: inputClass,
  });

  return (
    // key: paksa form dibuat ulang saat isian dikembalikan server, supaya
    // defaultValue yang baru benar-benar dipakai.
    <form key={JSON.stringify(values)} action={formAction} className="flex flex-col gap-6" noValidate>
      {(state.error || Object.keys(errors).length > 0) && (
        <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-700">
          {state.error ?? "Periksa kembali isian yang ditandai."}
        </p>
      )}

      <fieldset className="grid gap-4 rounded-xl border border-stone-200 bg-white p-5 sm:grid-cols-2">
        <legend className="px-1 text-sm font-semibold text-stone-900">Data klien</legend>
        <Field label="Nama klien" name="name" error={errors.name}>
          <input {...props("name")} required maxLength={200} />
        </Field>
        <Field label="Lembaga Sertifikasi" name="lembagaId" error={errors.lembagaId}>
          <select {...props("lembagaId")} required>
            <option value="">Pilih LS</option>
            {lembagaOptions.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Jenis usaha" name="businessType" error={errors.businessType}>
          <select {...props("businessType")} required>
            <option value="">Pilih jenis usaha</option>
            {BUSINESS_TYPES.map((t) => (
              <option key={t} value={t}>
                {BUSINESS_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Narahubung" name="contactPerson" error={errors.contactPerson}>
          <input {...props("contactPerson")} required maxLength={120} />
        </Field>
        <Field label="Alamat" name="address" error={errors.address}>
          <input {...props("address")} required maxLength={300} />
        </Field>
        <Field label="Provinsi" name="province" error={errors.province}>
          <input {...props("province")} required maxLength={100} list="province-options" />
          <datalist id="province-options">
            {provinceOptions.map((p) => (
              <option key={p} value={p} />
            ))}
          </datalist>
        </Field>
        <Field label="Ruang lingkup" name="scope" error={errors.scope}>
          <input {...props("scope")} required maxLength={200} list="scope-options" />
          <datalist id="scope-options">
            {scopeOptions.map((s) => (
              <option key={s} value={s} />
            ))}
          </datalist>
        </Field>
        <div className="grid grid-cols-2 gap-4">
          <Field label="Luas kebun (ha)" name="farmAreaHa" error={errors.farmAreaHa}>
            <input {...props("farmAreaHa")} required inputMode="decimal" />
          </Field>
          <Field label="Produktivitas (ton/ha)" name="productivityTonHa" error={errors.productivityTonHa}>
            <input {...props("productivityTonHa")} required inputMode="decimal" />
          </Field>
        </div>
      </fieldset>

      <fieldset className="grid gap-4 rounded-xl border border-stone-200 bg-white p-5 sm:grid-cols-4">
        <legend className="px-1 text-sm font-semibold text-stone-900">Tahapan sertifikasi</legend>
        <Field label="Tanggal kontrak" name="contractDate" error={errors.contractDate}>
          <input type="date" {...props("contractDate")} />
        </Field>
        <Field label="Audit tahap 1" name="audit1Date" error={errors.audit1Date}>
          <input type="date" {...props("audit1Date")} />
        </Field>
        <Field label="Audit tahap 2" name="audit2Date" error={errors.audit2Date}>
          <input type="date" {...props("audit2Date")} />
        </Field>
        <Field label="Tindakan perbaikan selesai" name="correctiveDoneDate" error={errors.correctiveDoneDate}>
          <input type="date" {...props("correctiveDoneDate")} />
        </Field>
      </fieldset>

      <fieldset className="grid gap-4 rounded-xl border border-stone-200 bg-white p-5 sm:grid-cols-3">
        <legend className="px-1 text-sm font-semibold text-stone-900">Sertifikat</legend>
        <Field
          label="Status"
          name="status"
          error={errors.status}
          hint="Status Dalam Proses: kosongkan data sertifikat."
        >
          <select {...props("status")} required>
            <option value="">Pilih status</option>
            {CLIENT_STATUSES.map((s) => (
              <option key={s} value={s}>
                {CLIENT_STATUS_LABELS[s]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Nomor sertifikat" name="certificateNumber" error={errors.certificateNumber}>
          <input {...props("certificateNumber")} maxLength={100} />
        </Field>
        <Field label="Tanggal lapor sertifikat" name="certificateReportedAt" error={errors.certificateReportedAt}>
          <input type="date" {...props("certificateReportedAt")} />
        </Field>
        <Field
          label="Tanggal terbit"
          name="issuedAt"
          error={errors.issuedAt}
          hint="Jadwal penilikan dihitung dari tanggal ini."
        >
          <input type="date" {...props("issuedAt")} />
        </Field>
        <Field label="Tanggal kedaluwarsa" name="expiresAt" error={errors.expiresAt}>
          <input type="date" {...props("expiresAt")} />
        </Field>
      </fieldset>

      <div className="flex gap-3">
        <button
          type="submit"
          disabled={pending}
          className="inline-flex items-center gap-2 rounded-md bg-stone-900 px-4 py-2 text-sm font-medium text-white hover:bg-stone-700 disabled:cursor-wait disabled:opacity-70"
        >
          {pending && <Spinner />}
          {pending ? "Menyimpan..." : "Simpan"}
        </button>
        <Link href={cancelHref} className="rounded-md px-4 py-2 text-sm text-stone-600 hover:bg-stone-100">
          Batal
        </Link>
      </div>
    </form>
  );
}
