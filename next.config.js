/** @type {import('next').NextConfig} */

// Cabeçalhos de segurança das áreas restritas (painel e login).
const areaRestrita = [
  { key: "Cache-Control", value: "no-store" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "same-origin" },
];

// Imagens do Cloudinary: libera só a pasta da NOSSA conta (o nome vem de CLOUDINARY_URL).
// Só o nome da conta é lido aqui; chave e segredo nunca entram na configuração.
const cloudName = /^cloudinary:\/\/[^:@/\s]+:[^:@/\s]+@([A-Za-z0-9_-]+)$/.exec(
  (process.env.CLOUDINARY_URL ?? "").trim(),
)?.[1];

const nextConfig = {
  images: {
    remotePatterns: cloudName
      ? [{ protocol: "https", hostname: "res.cloudinary.com", pathname: `/${cloudName}/image/upload/**` }]
      : [],
  },
  async headers() {
    return [
      { source: "/admin/:path*", headers: areaRestrita },
      { source: "/login", headers: areaRestrita },
    ];
  },
};

module.exports = nextConfig;
