/**
 * Importa para o banco o conteúdo dos arquivos em prisma/seed-data (os dados originais do site).
 * Só CRIA o que falta e nunca sobrescreve: pode rodar de novo sem apagar edições feitas no painel.
 *
 *   npm run db:seed
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { colecoes } from "./seed-data/colecao";
import { noticias } from "./seed-data/noticias";
import { projects } from "./seed-data/projects";
import { parsePriceToCents } from "../src/lib/format";
import { articleSchema } from "../src/lib/validations/article";
import { authorSchema } from "../src/lib/validations/author";
import { slugify, uniqueSlug } from "../src/lib/slug";
import { bookSchema } from "../src/lib/validations/book";
import { collectionSchema } from "../src/lib/validations/collection";
import { authorInfo, featuredAuthorNames } from "./seed-data/authors";

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error("Defina DIRECT_URL (ou DATABASE_URL) no arquivo .env");
}
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

type Role = "AUTHOR" | "ORGANIZER";

/**
 * "A / B"                         => A, B
 * "A - B (Organizadores)"         => A, B como organizadores
 * "A / B [Organizadores]"         => idem
 */
function parseAuthors(raw: string): { name: string; role: Role }[] {
  const role: Role = /organizadores?/i.test(raw) ? "ORGANIZER" : "AUTHOR";
  const clean = raw.replace(/[[(]\s*organizadores?\s*[\])]/gi, "").trim();
  return clean
    .split(/\s+[/-]\s+/)
    .map((n) => n.trim())
    .filter(Boolean)
    .map((name) => ({ name, role }));
}

/** Texto de cada coleção no menu do site (o que antes era fixo no código). */
const MENU_LABELS: Record<string, string> = {
  "narrar-cartografar": "Narrar, Cartografar (Narrativas)",
  "mutacoes-em-tempo-presente": "Mutações em Tempo Presente (Ensaios)",
  ambulante: "Ambulante (Escritas Performáticas)",
  "poesia-vida-linguagem": "Poesia, Vida, Linguagem",
};

async function resetSequence(table: "Book" | "Article") {
  await db.$executeRawUnsafe(
    `SELECT setval(pg_get_serial_sequence('"${table}"', 'id'), COALESCE((SELECT MAX(id) FROM "${table}"), 1))`,
  );
}

async function main() {
  // 1) Coleções ----------------------------------------------------------
  const collectionIdBySlug = new Map<string, number>();
  for (const [index, c] of colecoes.entries()) {
    const data = collectionSchema.parse({
      slug: c.caminho,
      title: c.title,
      description: c.texto,
      sortOrder: index,
      menuLabel: MENU_LABELS[c.caminho],
      inMenu: c.caminho !== "virus", // a Série Vírus é um link próprio no topo do menu
    });
    // Só cria: se já existe (e talvez foi editada no painel), não mexe.
    const row = await db.collection.upsert({
      where: { slug: data.slug },
      create: data,
      update: {},
    });
    collectionIdBySlug.set(row.slug, row.id);
  }

  // 2) Autores -----------------------------------------------------------
  // Todo nome que aparece em algum livro vira um Autor; só os que já tinham
  // biografia na página "Autores" ficam marcados como "em destaque".
  const names = new Set<string>(featuredAuthorNames);
  const takenSlugs = new Set((await db.book.findMany({ select: { slug: true } })).map((b) => b.slug));
  for (const p of projects) for (const a of parseAuthors(p.author)) names.add(a.name);

  const authorIdByName = new Map<string, number>();
  for (const name of names) {
    const featuredIndex = featuredAuthorNames.indexOf(name);
    const info = authorInfo[name];
    const data = authorSchema.parse({
      name,
      bio: info?.text,
      photo: info?.image,
      featured: featuredIndex >= 0,
      sortOrder: featuredIndex >= 0 ? featuredIndex : 100,
    });
    // Só cria: nunca sobrescreve um autor que o cliente já editou no painel.
    const row = await db.author.upsert({
      where: { name },
      create: data,
      update: {},
    });
    authorIdByName.set(name, row.id);
  }

  // 3) Livros (preservando os IDs, para as URLs /livro/100... continuarem valendo)
  for (const p of projects) {
    const soldOut = /\(\s*esgotado\s*\)/i.test(p.title);
    const collectionId = collectionIdBySlug.get(p.categorylink);
    if (!collectionId) throw new Error(`Coleção desconhecida: ${p.categorylink} (livro ${p.id})`);

    const data = bookSchema.parse({
      title: p.title.replace(/\s*\(\s*esgotado\s*\)\s*/i, "").trim(),
      description: p.description,
      year: p.ano,
      pages: p.pag,
      priceCents: parsePriceToCents(p.price) ?? undefined,
      coverImage: p.img,
      buyUrl: p.buy,
      whatsappUrl: p.whats,
      soldOut,
      published: true,
      collectionId,
      authors: parseAuthors(p.author).map((a) => ({
        authorId: authorIdByName.get(a.name)!,
        role: a.role,
      })),
    });

    const { authors, ...book } = data;
    const fields = {
      ...book,
      pages: book.pages ?? null,
      priceCents: book.priceCents ?? null,
      buyUrl: book.buyUrl ?? null,
      whatsappUrl: book.whatsappUrl ?? null,
    };
    // O slug é definido só na criação: rodar o seed de novo não muda endereços já publicados.
    const existing = await db.book.findUnique({ where: { id: p.id }, select: { slug: true } });
    const slug = existing?.slug ?? uniqueSlug(slugify(fields.title), takenSlugs);
    takenSlugs.add(slug);
    // Só cria: livro que já existe (e pode ter sido editado no painel) fica como está.
    if (existing) continue;
    await db.book.create({ data: { id: p.id, slug, ...fields } });
    await db.bookAuthor.createMany({
      data: authors.map((a, position) => ({ bookId: p.id, authorId: a.authorId, role: a.role, position })),
    });
  }
  await resetSequence("Book");

  // 4) Notícias / artigos ------------------------------------------------
  // A ordem do array é a ordem de exibição; as datas abaixo só a preservam
  // (a mais recente primeiro) e podem ser ajustadas depois pelo painel.
  const takenArticleSlugs = new Set((await db.article.findMany({ select: { slug: true } })).map((a) => a.slug));
  const baseDate = Date.UTC(2026, 0, 1);
  for (const [index, n] of noticias.entries()) {
    const data = articleSchema.parse({
      title: n.title,
      subtitle: n.subt,
      authorName: n.author,
      sections: n.sections,
      closingText: n.endtxt,
      externalUrl: n.link,
      inMagazine: n.revista ?? false,
      thumbnail: n.miniatureImg,
      published: true,
    });
    const fields = {
      ...data,
      subtitle: data.subtitle ?? null,
      authorName: data.authorName ?? null,
      closingText: data.closingText ?? null,
      externalUrl: data.externalUrl ?? null,
      publishedAt: new Date(baseDate + (noticias.length - index) * 86_400_000),
    };
    // Só cria; o endereço (slug) é definido na criação e nunca muda sozinho.
    const exists = await db.article.findUnique({ where: { id: n.id }, select: { id: true } });
    if (exists) continue;
    const slug = uniqueSlug(slugify(fields.title, "noticia"), takenArticleSlugs);
    takenArticleSlugs.add(slug);
    await db.article.create({ data: { id: n.id, slug, ...fields } });
  }
  await resetSequence("Article");

  // 5) Resumo ------------------------------------------------------------
  const [c, a, b, ba, n] = await Promise.all([
    db.collection.count(),
    db.author.count(),
    db.book.count(),
    db.bookAuthor.count(),
    db.article.count(),
  ]);
  console.log(`Seed concluído: ${c} coleções, ${a} autores, ${b} livros (${ba} vínculos livro-autor), ${n} notícias.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
