// Aturan hak akses per role, sebagai fungsi murni (tanpa Prisma, tanpa request).
// Dipakai di dua lapis: proxy.js (proteksi halaman) dan di setiap Route Handler /
// Server Action (proteksi data). Prinsipnya "fail closed": kalau ragu, tolak.

export const ROLES = Object.freeze({
  ADMIN: "admin",
  PENGAWAS: "pengawas",
  LEMBAGA: "lembaga",
});

const ALL_ROLES = Object.values(ROLES);
const STAFF = [ROLES.ADMIN, ROLES.PENGAWAS];

export const ROLE_LABELS = Object.freeze({
  admin: "Admin",
  pengawas: "Pengawas",
  lembaga: "Lembaga Sertifikasi",
});

const PUBLIC_PATHS = ["/login"];

// Dicek berurutan; aturan pertama yang cocok yang dipakai.
// Path yang tidak cocok dengan aturan mana pun boleh diakses semua role yang sah.
const ROUTE_RULES = [
  // Export dan impor Excel (termasuk unduh template) hanya admin
  // (keputusan pemilik project). Harus sebelum aturan staf di bawah.
  { pattern: /^\/clients\/(import|export)(\/|$)/, roles: [ROLES.ADMIN] },
  // Tambah dan edit klien hanya admin: pengawas murni penilai, supaya tidak bisa
  // menghapus pelanggaran dengan mengubah tanggal lapor (melewati maker-checker).
  { pattern: /^\/clients\/(new|[^/]+\/edit)(\/|$)/, roles: [ROLES.ADMIN] },
  { prefix: "/monitoring", roles: STAFF },
  // Pemberitahuan teguran: halaman milik akun lembaga.
  { prefix: "/notifications", roles: [ROLES.LEMBAGA] },
  { prefix: "/api/demo", roles: [ROLES.ADMIN] },
];

function matchesPrefix(pathname, prefix) {
  return pathname === prefix || pathname.startsWith(`${prefix}/`);
}

function ruleMatches(rule, pathname) {
  return rule.pattern ? rule.pattern.test(pathname) : matchesPrefix(pathname, rule.prefix);
}

export function isValidRole(role) {
  return ALL_ROLES.includes(role);
}

export function isPublicPath(pathname) {
  return PUBLIC_PATHS.some((p) => matchesPrefix(pathname, p));
}

/** Boleh tidaknya role membuka path (halaman atau API). */
export function canAccessPath(role, pathname) {
  if (!isValidRole(role)) return false;
  const rule = ROUTE_RULES.find((r) => ruleMatches(r, pathname));
  return rule ? rule.roles.includes(role) : true;
}

/**
 * Filter Prisma `where` untuk data klien sesuai user.
 * Role lembaga SELALU dibatasi ke lembagaId miliknya.
 */
export function clientScopeWhere(user) {
  if (!user || !isValidRole(user.role)) throw new Error("Akses ditolak");
  if (user.role !== ROLES.LEMBAGA) return {};
  if (!Number.isInteger(user.lembagaId)) throw new Error("Akun lembaga tidak terhubung ke LS");
  return { lembagaId: user.lembagaId };
}

/**
 * Tambah dan edit data klien: hanya admin. Pengawas tidak boleh, karena tanggal
 * lapor dan penilikan menentukan pelanggaran yang ia nilai sendiri.
 */
export function canEditClient(role) {
  return role === ROLES.ADMIN;
}

/**
 * Sanksi status klien: terapkan rekomendasi Bekukan/Cabut (rule 5.8) dan
 * Bekukan karena pelanggaran (rule 5.9). Wewenang penilai: admin dan pengawas.
 */
export function canApplySanction(role) {
  return STAFF.includes(role);
}

export function canDeleteClient(role) {
  return role === ROLES.ADMIN;
}

/** Export dan impor klien lewat Excel: hanya admin. */
export function canTransferClients(role) {
  return role === ROLES.ADMIN;
}

/**
 * SPEC 6.4: lembaga mengajukan tindak lanjut pelanggaran kliennya sendiri
 * (pelapor). Admin juga boleh, dan pengajuannya langsung disetujui.
 * Pengawas tidak: ia murni penilai.
 */
export function canSubmitResolution(role) {
  return role === ROLES.LEMBAGA || role === ROLES.ADMIN;
}

/** Mengirim teguran ke LS: admin dan pengawas, tanpa persetujuan admin (rule 5.9). */
export function canSendWarning(role) {
  return STAFF.includes(role);
}

/**
 * Menyetujui atau menolak pengajuan tindak lanjut: admin dan pengawas.
 * Pengaju tidak boleh meninjau pengajuannya sendiri (dicek di planReview).
 */
export function canReviewResolution(role) {
  return STAFF.includes(role);
}

/**
 * Tujuan redirect setelah login. Hanya path internal yang diterima,
 * supaya link login tidak bisa dipakai untuk mengarahkan ke situs lain.
 */
export function safeRedirectPath(value, fallback = "/dashboard") {
  if (typeof value !== "string" || value === "") return fallback;

  let path = value;
  if (/^https?:\/\//i.test(value)) {
    // URL lengkap (proxy mengirim callbackUrl dalam bentuk ini): ambil path-nya
    // saja, sehingga host lain tidak pernah bisa jadi tujuan redirect.
    try {
      const url = new URL(value);
      path = `${url.pathname}${url.search}`;
    } catch {
      return fallback; // URL rusak, mis. "http://"
    }
  }

  if (!path.startsWith("/") || path.startsWith("//") || path.startsWith("/\\")) return fallback;
  const pathname = path.split("?")[0];
  if (pathname === "/" || isPublicPath(pathname)) return fallback;
  return path;
}
