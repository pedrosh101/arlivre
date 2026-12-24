import type { Article } from "@prisma/client";
import { safeHttpUrl } from "@/lib/safe-url";
import { articleSectionSchema } from "@/lib/validations/article";
import { db } from "@/server/db";
import type { News } from "../../../types/index";
import { z } from "zod";

const sectionsSchema = z.array(articleSectionSchema);

function toNews(a: Article): News {
  // As seções vêm de uma coluna JSON; se algo estiver fora do formato, não derruba o site.
  const sections = sectionsSchema.safeParse(a.sections);
  return {
    id: a.id,
    slug: a.slug,
    title: a.title,
    author: a.authorName ?? undefined,
    subt: a.subtitle ?? undefined,
    endtxt: a.closingText ?? undefined,
    link: safeHttpUrl(a.externalUrl),
    revista: a.inMagazine,
    sections: sections.success ? sections.data : [],
    miniatureImg: a.thumbnail,
  };
}

/** Notícias publicadas, as mais recentes primeiro. */
export async function listPublishedArticles(opts: { magazineOnly?: boolean } = {}): Promise<News[]> {
  const rows = await db.article.findMany({
    where: { published: true, ...(opts.magazineOnly ? { inMagazine: true } : {}) },
    orderBy: [{ publishedAt: "desc" }, { id: "desc" }],
  });
  return rows.map(toNews);
}

/** Slugs das notícias publicadas (para pré-gerar as páginas no build). */
export async function listPublishedArticleSlugs(): Promise<string[]> {
  const rows = await db.article.findMany({ where: { published: true }, select: { slug: true } });
  return rows.map((r) => r.slug);
}

/** Uma notícia publicada pelo endereço (slug), ou null (inexistente ou escondida). */
export async function getPublishedArticle(slug: string): Promise<News | null> {
  const row = await db.article.findFirst({ where: { slug, published: true } });
  return row ? toNews(row) : null;
}
