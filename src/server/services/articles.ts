import type { Article } from "@prisma/client";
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
    title: a.title,
    author: a.authorName ?? undefined,
    subt: a.subtitle ?? undefined,
    endtxt: a.closingText ?? undefined,
    link: a.externalUrl ?? undefined,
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

export async function listPublishedArticleIds(): Promise<number[]> {
  const rows = await db.article.findMany({ where: { published: true }, select: { id: true } });
  return rows.map((r) => r.id);
}

export async function getPublishedArticle(id: number): Promise<News | null> {
  const row = await db.article.findFirst({ where: { id, published: true } });
  return row ? toNews(row) : null;
}
