import { Prisma } from "@prisma/client";
import { slugify, uniqueSlug } from "@/lib/slug";
import type { BookInput } from "@/lib/validations/book";
import { db } from "@/server/db";
import { AdminError } from "./admin-error";

/** Erro com mensagem própria para mostrar no painel. */
export class BookAdminError extends AdminError {}

const adminInclude = {
  collection: { select: { id: true, title: true } },
  authors: { include: { author: { select: { id: true, name: true } } }, orderBy: { position: "asc" } },
} satisfies Prisma.BookInclude;

export type AdminBook = Prisma.BookGetPayload<{ include: typeof adminInclude }>;

/** Todos os livros (inclusive escondidos), os mais novos primeiro. */
export function listBooksForAdmin(): Promise<AdminBook[]> {
  return db.book.findMany({ include: adminInclude, orderBy: { id: "desc" } });
}

export function getBookForAdmin(id: number): Promise<AdminBook | null> {
  return db.book.findUnique({ where: { id }, include: adminInclude });
}

export function listCollectionOptions() {
  return db.collection.findMany({
    select: { id: true, title: true },
    orderBy: [{ sortOrder: "asc" }, { title: "asc" }],
  });
}

export function listAuthorOptions() {
  return db.author.findMany({ select: { id: true, name: true }, orderBy: { name: "asc" } });
}

/** Endereço livre para o título: "titulo", ou "titulo-2" se já existir. */
async function freeSlug(title: string): Promise<string> {
  const base = slugify(title);
  const rows = await db.book.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } });
  return uniqueSlug(base, new Set(rows.map((r) => r.slug)));
}

/** Confere se coleção e autores existem, para dar uma mensagem clara em vez de erro de banco. */
async function checkReferences(input: BookInput) {
  const [collection, authorCount] = await Promise.all([
    db.collection.count({ where: { id: input.collectionId } }),
    db.author.count({ where: { id: { in: input.authors.map((a) => a.authorId) } } }),
  ]);
  if (!collection) throw new BookAdminError("Coleção: a coleção escolhida não existe mais.");
  if (authorCount !== input.authors.length) throw new BookAdminError("Autores: algum autor escolhido não existe mais.");
}

function fieldsOf(input: BookInput) {
  const { authors: _authors, ...book } = input;
  void _authors;
  return {
    ...book,
    pages: book.pages ?? null,
    priceCents: book.priceCents ?? null,
    buyUrl: book.buyUrl ?? null,
    whatsappUrl: book.whatsappUrl ?? null,
  };
}

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** Cria o livro com endereço gerado a partir do título. */
export async function createBook(input: BookInput): Promise<{ id: number; slug: string }> {
  await checkReferences(input);
  for (let attempt = 0; attempt < 4; attempt++) {
    const slug = await freeSlug(input.title);
    try {
      return await db.$transaction(async (tx) => {
        const book = await tx.book.create({ data: { slug, ...fieldsOf(input) }, select: { id: true, slug: true } });
        await tx.bookAuthor.createMany({
          data: input.authors.map((a, position) => ({ bookId: book.id, authorId: a.authorId, role: a.role, position })),
        });
        return book;
      });
    } catch (e) {
      if (!isUniqueViolation(e)) throw e; // dois cadastros ao mesmo tempo escolheram o mesmo slug: tenta de novo
    }
  }
  throw new BookAdminError("Não foi possível gerar um endereço para o livro. Tente de novo.");
}

/** Edita o livro. O endereço (slug) NÃO muda, para não quebrar links já compartilhados. */
export async function updateBook(id: number, input: BookInput): Promise<{ id: number; slug: string }> {
  await checkReferences(input);
  return db.$transaction(async (tx) => {
    const existing = await tx.book.findUnique({ where: { id }, select: { id: true } });
    if (!existing) throw new BookAdminError("Este livro não existe mais.");
    const book = await tx.book.update({ where: { id }, data: fieldsOf(input), select: { id: true, slug: true } });
    await tx.bookAuthor.deleteMany({ where: { bookId: id } });
    await tx.bookAuthor.createMany({
      data: input.authors.map((a, position) => ({ bookId: id, authorId: a.authorId, role: a.role, position })),
    });
    return book;
  });
}

async function patchBook(id: number, data: Prisma.BookUpdateInput) {
  try {
    await db.book.update({ where: { id }, data });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") {
      throw new BookAdminError("Este livro não existe mais.");
    }
    throw e;
  }
}

export const setBookPublished = (id: number, published: boolean) => patchBook(id, { published });
export const setBookSoldOut = (id: number, soldOut: boolean) => patchBook(id, { soldOut });

/** Apaga o livro e seus vínculos com autores. A imagem da capa continua na biblioteca. */
export async function deleteBook(id: number): Promise<void> {
  try {
    await db.book.delete({ where: { id } });
  } catch (e) {
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025") return; // já foi apagado
    throw e;
  }
}
