import type { Prisma } from "@prisma/client";
import { formatAuthors, formatPrice } from "@/lib/format";
import { safeHttpUrl } from "@/lib/safe-url";
import { db } from "@/server/db";
import type { Project } from "../../../types/index";

const include = {
  collection: true,
  authors: { include: { author: true }, orderBy: { position: "asc" } },
} satisfies Prisma.BookInclude;

type BookRow = Prisma.BookGetPayload<{ include: typeof include }>;

/** Converte a linha do banco no formato que as páginas já usam. */
function toProject(b: BookRow): Project {
  return {
    id: b.id,
    slug: b.slug,
    title: b.soldOut ? `${b.title} (ESGOTADO)` : b.title,
    author: formatAuthors(b.authors),
    description: b.description,
    category: b.collection.title,
    categorylink: b.collection.slug,
    img: b.coverImage,
    ano: String(b.year),
    pag: b.pages != null ? String(b.pages) : "",
    price: formatPrice(b.priceCents),
    buy: safeHttpUrl(b.buyUrl) ?? "",
    whats: safeHttpUrl(b.whatsappUrl) ?? "",
  };
}

/** Livros publicados, os mais recentes primeiro (home). */
export async function listPublishedBooks(): Promise<Project[]> {
  const rows = await db.book.findMany({
    where: { published: true },
    include,
    orderBy: { id: "desc" },
  });
  return rows.map(toProject);
}

/** Livros publicados de uma coleção, na ordem de cadastro. */
export async function listPublishedBooksByCollection(slug: string): Promise<Project[]> {
  const rows = await db.book.findMany({
    where: { published: true, collection: { slug } },
    include,
    orderBy: { id: "asc" },
  });
  return rows.map(toProject);
}

/** Slugs dos livros publicados (para pré-gerar as páginas no build). */
export async function listPublishedBookSlugs(): Promise<string[]> {
  const rows = await db.book.findMany({ where: { published: true }, select: { slug: true } });
  return rows.map((r) => r.slug);
}

/** Um livro publicado pelo endereço (slug), ou null (inexistente ou escondido). */
export async function getPublishedBook(slug: string): Promise<Project | null> {
  const row = await db.book.findFirst({
    where: { slug, published: true },
    include,
  });
  return row ? toProject(row) : null;
}
