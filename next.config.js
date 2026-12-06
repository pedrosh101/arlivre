/** @type {import('next').NextConfig} */

// Cabeçalhos de segurança das áreas restritas (painel e login).
const areaRestrita = [
  { key: "Cache-Control", value: "no-store" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
];

const nextConfig = {
  async headers() {
    return [
      { source: "/admin/:path*", headers: areaRestrita },
      { source: "/login", headers: areaRestrita },
    ];
  },
};

module.exports = nextConfig;
