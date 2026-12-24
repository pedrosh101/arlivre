/** @type {import('next').NextConfig} */

const isDev = process.env.NODE_ENV !== "production";

// Política de conteúdo (CSP): diz ao navegador de onde o site pode carregar coisas.
// Em produção o Next precisa de scripts "inline" (o carregamento das páginas), por isso
// script-src tem 'unsafe-inline': uma CSP rígida, com nonce, exigiria renderizar toda página
// a cada visita e acabaria com o cache de 1 hora. Mesmo assim ela já fecha várias portas:
// nada de plugins, nada de <base> falso, formulários só para o próprio site, imagens só
// das origens listadas e requisições (fetch) só para o próprio site.
// 'unsafe-eval' só no desenvolvimento (o Turbopack precisa dele para recarregar a página).
const csp = [
  "default-src 'self'",
  "img-src 'self' data: blob: https://res.cloudinary.com https://upload.wikimedia.org",
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}`,
  "style-src 'self' 'unsafe-inline'",
  "font-src 'self' data:",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

// MODO DA CSP: em PRODUÇÃO ela BLOQUEIA ("Content-Security-Policy"): foi conferido no deploy de
// teste, com o console (F12) limpo na home, num livro, numa notícia e no painel. Em desenvolvimento
// só OBSERVA ("Report-Only", avisa no console sem bloquear), para a recarga automática do Next
// (que abre conexões próprias) nunca atrapalhar o trabalho. Se uma página nova precisar de
// outra origem, confira o console no deploy ANTES de publicar: em produção o navegador bloqueia.
const CSP_HEADER = isDev ? "Content-Security-Policy-Report-Only" : "Content-Security-Policy";

// Cabeçalhos de segurança do site inteiro.
const siteWide = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
  // Combina com o HTTPS da hospedagem: por 1 ano o navegador só abre o site por https.
  { key: "Strict-Transport-Security", value: "max-age=31536000" },
  { key: CSP_HEADER, value: csp },
];

// Áreas restritas (painel e login): tudo do site inteiro + não guardar em cache,
// referrer só interno e fora dos buscadores. Mesmas chaves, valores mais rígidos.
const areaRestrita = [
  ...siteWide.filter((h) => h.key !== "Referrer-Policy"),
  { key: "Cache-Control", value: "no-store" },
  { key: "Referrer-Policy", value: "same-origin" },
  { key: "X-Robots-Tag", value: "noindex, nofollow" },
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
      { source: "/:path*", headers: siteWide },
      { source: "/admin/:path*", headers: areaRestrita },
      { source: "/login", headers: areaRestrita },
    ];
  },
};

module.exports = nextConfig;
