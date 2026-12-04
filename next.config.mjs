/** @type {import('next').NextConfig} */
const nextConfig = {
  // cacheComponents & partialPrefetching sengaja tidak diaktifkan:
  // semua halaman app ini bergantung pada user yang login (per request),
  // jadi fitur prerender/cache tidak memberi manfaat dan menambah kerumitan.
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
