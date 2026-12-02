import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Game Unity WebGL di-host terpisah dan disematkan via <iframe>.
  // Untuk CSP ketat, batasi `frame-src` ke domain static hosting game (lihat WEBGL_ALLOWED_HOSTS).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Halaman Miraii Edu tidak boleh di-embed situs lain (clickjacking).
          { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
        ],
      },
    ];
  },
};

export default nextConfig;
