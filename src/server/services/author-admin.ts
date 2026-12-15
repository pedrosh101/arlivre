import { Prisma } from "@prisma/client";
import type { AuthorInput } from "@/lib/validations/author";
import { authorInUseMessage } from "@/lib/admin-messages";
import { db } from "@/server/db";
import { AdminError } from "./admin-error";

export type AdminAuthor = Prisma.AuthorGetPayload<{ include: { _count: { select: { books: true } } } }>;

/** Autores em destaque primeiro (na ordem da página "Autores"), depois os demais por nome. */
export function listAuthorsForAdmin(): Promise<AdminAuthor[]> {
  return db.author.findMany({
    include: { _count: { select: { books: true } } },
    orderBy: [{ featured: "desc" }, { sortOrder: "asc" }, { name: "asc" }],
  });
}

export function getAuthorForAdmin(id: number) {
  return db.author.findUnique({ where: { id }, include: { _count: { select: { books: true } } } });
}

const fieldsOf = (i: AuthorInput) => ({
  name: i.name,
  bio: i.bio ?? null,
  photo: i.photo ?? null,
  featured: i.featured,
  sortOrder: i.sortOrder,
});

/** Nomes iguais só na caixa ("joão" e "João") contam como o mesmo autor. */
async function assertNameFree(name: string, exceptId?: number) {
  const dup = await db.author.findFirst({
    where: { name: { equals: name, mode: "insensitive" }, ...(exceptId ? { id: { not: exceptId } } : {}) },
    select: { id: true },
  });
  if (dup) throw new AdminError("Nome: já existe um autor com esse nome.");
}

const isUnique = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";
const isMissing = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2025";

export async function createAuthor(input: AuthorInput): Promise<{ id: number }> {
  await assertNameFree(input.name);
  try {
    return await db.author.create({ data: fieldsOf(input), select: { id: true } });
  } catch (e) {
    if (isUnique(e)) throw new AdminError("Nome: já existe um autor com esse nome.");
    throw e;
  }
}

export async function updateAuthor(id: number, input: AuthorInput): Promise<{ id: number }> {
  await assertNameFree(input.name, id);
  try {
    return await db.author.update({ where: { id }, data: fieldsOf(input), select: { id: true } });
  } catch (e) {
    if (isMissing(e)) throw new AdminError("Este autor não existe mais.");
    if (isUnique(e)) throw new AdminError("Nome: já existe um autor com esse nome.");
    throw e;
  }
}

/** Não apaga autor que ainda está em livros: o banco recusaria, e o livro ficaria sem autor. */
export async function deleteAuthor(id: number): Promise<void> {
  const author = await db.author.findUnique({ where: { id }, include: { _count: { select: { books: true } } } });
  if (!author) return; // já foi apagado
  if (author._count.books > 0) {
    throw new AdminError(authorInUseMessage(author.name, author._count.books));
  }
  try {
    await db.author.delete({ where: { id } });
  } catch (e) {
    if (isMissing(e)) return;
    // Alguém vinculou o autor a um livro neste instante: o banco recusa (Restrict).
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2003") {
      throw new AdminError("Este autor acabou de ser vinculado a um livro e não pode ser apagado.");
    }
    throw e;
  }
}
