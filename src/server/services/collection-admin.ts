import { Prisma } from "@prisma/client";
import { collectionInUseMessage } from "@/lib/admin-messages";
import { slugify, uniqueSlug } from "@/lib/slug";
import type { CollectionFormInput } from "@/lib/validations/collection";
import { db } from "@/server/db";
import { AdminError } from "./admin-error";

export type AdminCollection = Prisma.CollectionGetPayload<{ include: { _count: { select: { books: true } } } }>;

export function listCollectionsForAdmin(): Promise<AdminCollection[]> {
  return db.collection.findMany({
    include: { _count: { select: { books: true } } },
    orderBy: [{ sortOrder: "asc" }, { id: "asc" }],
  });
}

export function getCollectionForAdmin(id: number) {
  return db.collection.findUnique({ where: { id }, include: { _count: { select: { books: true } } } });
}

/** Próximo número de ordem (depois da última coleção), para pré-preencher o cadastro. */
export async function nextCollectionOrder(): Promise<number> {
  const last = await db.collection.aggregate({ _max: { sortOrder: true } });
  return (last._max.sortOrder ?? -1) + 1;
}

async function freeSlug(title: string): Promise<string> {
  const base = slugify(title, "colecao");
  const rows = await db.collection.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } });
  return uniqueSlug(base, new Set(rows.map((r) => r.slug)));
}

const fieldsOf = (i: CollectionFormInput) => ({
  title: i.title,
  description: i.description,
  sortOrder: i.sortOrder,
  menuLabel: i.menuLabel ?? null,
  inMenu: i.inMenu,
});

const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** Cria a coleção com endereço gerado do título. */
export async function createCollection(input: CollectionFormInput): Promise<{ id: number; slug: string }> {
  for (let attempt = 0; attempt < 4; attempt++) {
    const slug = await freeSlug(input.title);
    try {
      return await db.collection.create({ data: { slug, ...fieldsOf(input) }, select: { id: true, slug: true } });
    } catch (e) {
      if (!isUnique(e)) throw e; // dois cadastros simultâneos escolheram o mesmo slug: tenta de novo
    }
  }
  throw new AdminError("Não foi possível gerar um endereço para a coleção. Tente de novo.");
}

/** Edita a coleção. O endereço (slug) NÃO muda, para não quebrar links já compartilhados. */
export async function updateCollection(id: number, input: CollectionFormInput): Promise<{ id: number; slug: string }> {
  try {
    return await db.collection.update({ where: { id }, data: fieldsOf(input), select: { id: true, slug: true } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") {
      throw new AdminError("Esta coleção não existe mais.");
    }
    throw e;
  }
}

/** Não apaga coleção com livros (o banco também recusa): primeiro mude os livros de coleção. */
export async function deleteCollection(id: number): Promise<void> {
  const c = await db.collection.findUnique({ where: { id }, include: { _count: { select: { books: true } } } });
  if (!c) return;
  if (c._count.books > 0) {
    throw new AdminError(collectionInUseMessage(c.title, c._count.books));
  }
  try {
    await db.collection.delete({ where: { id } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") return;
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003") {
      throw new AdminError("Esta coleção acabou de receber um livro e não pode ser apagada.");
    }
    throw e;
  }
}
