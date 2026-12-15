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
function cloudNameFromEnv() {
  let v = (process.env.CLOUDINARY_URL ?? "").trim();
  if (/^(["'`]).*\1$/.test(v)) v = v.slice(1, -1).trim(); // aspas coladas junto
  if (!v.startsWith("cloudinary://")) return undefined;
  const name = v.slice(v.lastIndexOf("@") + 1);
  return /^[A-Za-z0-9_.-]+$/.test(name) && v.includes("@") ? name : undefined;
}
const cloudName = cloudNameFromEnv();

// URLs antigas dos livros (/livro/100): redirecionamento permanente (308) para o endereço novo.
// Só os 22 livros que já existiam tinham URL numérica pública; os novos já nascem com slug.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- next.config.js é CommonJS
const legacyBookSlugs = require("./src/lib/legacy-book-redirects.json");

// Idem para as notícias (/noticias/1).
// eslint-disable-next-line @typescript-eslint/no-require-imports -- next.config.js é CommonJS
const legacyArticleSlugs = require("./src/lib/legacy-article-redirects.json");

const legacyRedirects = (base, map) =>
  Object.entries(map).map(([id, slug]) => ({
    source: `/${base}/${id}`,
    destination: `/${base}/${slug}`,
    permanent: true,
  }));

const nextConfig = {
  async redirects() {
    return [...legacyRedirects("livro", legacyBookSlugs), ...legacyRedirects("noticias", legacyArticleSlugs)];
  },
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
