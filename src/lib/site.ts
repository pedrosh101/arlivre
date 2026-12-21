import type { MetadataRoute } from "next";

/**
 * robots.txt e sitemap.xml: a lógica fica aqui (sem banco, sem Next) para poder ser testada.
 * Os arquivos src/app/robots.ts e src/app/sitemap.ts só juntam estas funções com os dados do site.
 */

/** Endereço público do site (https://dominio.com.br), vindo do NEXTAUTH_URL. null se faltar ou for inválido. */
export function siteOrigin(raw: string | undefined): string | null {
  if (!raw) return null;
  try {
    const u = new URL(raw);
    return u.protocol === "https:" || u.protocol === "http:" ? u.origin : null;
  } catch {
    return null;
  }
}

/** Páginas públicas fixas. Toda página nova da raiz de src/app precisa entrar aqui (um teste confere). */
export const STATIC_PUBLIC_PATHS = ["/", "/ar-livre", "/autores", "/comite-editorial", "/revista"] as const;

/**
 * Áreas que não devem ser visitadas por robôs. Atenção: isto NÃO protege nada, é só um pedido
 * educado. Quem protege é o login (e, em /admin e /login, o cabeçalho noindex).
 */
export const PRIVATE_PATHS = ["/admin", "/login", "/api/"] as const;

export function buildRobots(origin: string | null): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", allow: "/", disallow: [...PRIVATE_PATHS] },
    ...(origin ? { sitemap: `${origin}/sitemap.xml` } : {}),
  };
}

export type SitemapSlugs = { books: string[]; articles: string[]; collections: string[] };

export function buildSitemap(origin: string | null, slugs: SitemapSlugs): MetadataRoute.Sitemap {
  if (!origin) return []; // sem endereço público confiável, melhor um sitemap vazio do que links errados
  const paths = [
    ...STATIC_PUBLIC_PATHS,
    ...slugs.collections.map((s) => `/colecoes/${encodeURIComponent(s)}`),
    ...slugs.books.map((s) => `/livro/${encodeURIComponent(s)}`),
    ...slugs.articles.map((s) => `/noticias/${encodeURIComponent(s)}`),
  ];
  return [...new Set(paths)].map((p) => ({ url: `${origin}${p}` }));
}
