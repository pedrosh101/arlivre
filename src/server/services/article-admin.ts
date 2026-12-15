import { Prisma } from "@prisma/client";
import type { ArticleFormData } from "@/lib/article-form";
import { slugify, uniqueSlug } from "@/lib/slug";
import { db } from "@/server/db";
import { AdminError } from "./admin-error";

export type AdminArticle = Prisma.ArticleGetPayload<object>;

/** Todas as notícias (inclusive escondidas), as mais recentes primeiro. */
export function listArticlesForAdmin(): Promise<AdminArticle[]> {
  return db.article.findMany({ orderBy: [{ publishedAt: "desc" }, { id: "desc" }] });
}

export function getArticleForAdmin(id: number) {
  return db.article.findUnique({ where: { id } });
}

async function freeSlug(title: string): Promise<string> {
  const base = slugify(title, "noticia");
  const rows = await db.article.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } });
  return uniqueSlug(base, new Set(rows.map((r) => r.slug)));
}

const fieldsOf = (i: ArticleFormData) => ({
  title: i.title,
  subtitle: i.subtitle ?? null,
  authorName: i.authorName ?? null,
  sections: i.sections as unknown as Prisma.InputJsonValue,
  closingText: i.closingText ?? null,
  externalUrl: i.externalUrl ?? null,
  inMagazine: i.inMagazine,
  thumbnail: i.thumbnail,
  published: i.published,
  publishedAt: i.publishedAt,
});

const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
const isMissing = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025";

export async function createArticle(input: ArticleFormData): Promise<{ id: number; slug: string }> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const slug = await freeSlug(input.title);
    try {
      return await db.article.create({ data: { slug, ...fieldsOf(input) }, select: { id: true, slug: true } });
    } catch (e) {
      if (!isUnique(e)) throw e;
    }
  }
  throw new AdminError("Não foi possível gerar um endereço para a notícia. Tente de novo.");
}

/** Edita a notícia. O endereço (slug) NÃO muda, para não quebrar links já compartilhados. */
export async function updateArticle(id: number, input: ArticleFormData): Promise<{ id: number; slug: string }> {
  try {
    return await db.article.update({ where: { id }, data: fieldsOf(input), select: { id: true, slug: true } });
  } catch (e) {
    if (isMissing(e)) throw new AdminError("Esta notícia não existe mais.");
    throw e;
  }
}

export async function setArticlePublished(id: number, published: boolean): Promise<void> {
  try {
    await db.article.update({ where: { id }, data: { published } });
  } catch (e) {
    if (isMissing(e)) throw new AdminError("Esta notícia não existe mais.");
    throw e;
  }
}

/** Apaga a notícia. As imagens continuam na biblioteca (/admin/imagens). */
export async function deleteArticle(id: number): Promise<void> {
  try {
    await db.article.delete({ where: { id } });
  } catch (e) {
    if (isMissing(e)) return;
    throw e;
  }
}
