/**
 * Inventário do banco (SÓ LEITURA): compara o que está gravado com o conteúdo original do site e
 * mostra o que sobra (itens de teste, por exemplo) e o que falta.
 *
 *   npm run db:inventario
 *
 * Mostra o banco ao qual está conectado (endereço do servidor e nome, sem senha). Para olhar o banco
 * de PRODUÇÃO, defina DIRECT_URL (e DATABASE_URL) numa janela do PowerShell separada, só para ela.
 * Não altera nada.
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { compararComSeed, formatarInventario } from "./inventario-lib";

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) throw new Error("Defina DIRECT_URL (ou DATABASE_URL) na sessão ou no arquivo .env");
const url = new URL(connectionString);
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

async function main() {
  console.log(`Banco: ${url.hostname}  /  ${url.pathname.slice(1)}   (somente leitura)\n`);

  try {
    const mig = await db.$queryRawUnsafe<{ nome: string; ok: boolean }[]>(
      'SELECT migration_name::text AS nome, (finished_at IS NOT NULL) AS ok FROM "_prisma_migrations" ORDER BY 1',
    );
    const ruins = mig.filter((m) => !m.ok).length;
    console.log(`Migrations aplicadas: ${mig.length}${ruins ? `  (ATENÇÃO: ${ruins} não terminou)` : ""}`);
    for (const m of mig) console.log(`  - ${m.nome}${m.ok ? "" : "  <- NÃO TERMINOU"}`);
  } catch {
    console.log("Migrations aplicadas: nenhuma (o banco ainda não foi preparado: rode npm run db:deploy)");
    console.log("Tabelas ausentes: o inventário abaixo não pode ser feito.");
    return;
  }

  const [books, articles, collections, authors, users] = await Promise.all([
    db.book.findMany({ select: { id: true, title: true } }),
    db.article.findMany({ select: { id: true, title: true } }),
    db.collection.findMany({ select: { slug: true } }),
    db.author.findMany({ select: { name: true, _count: { select: { books: true } } } }),
    db.user.findMany({ select: { email: true, role: true, active: true } }),
  ]);

  const inv = compararComSeed({
    books,
    articles,
    collections,
    authors: authors.map((a) => ({ name: a.name, livros: a._count.books })),
  });
  const { linhas, limpo } = formatarInventario(inv);
  console.log("\nConteúdo:");
  for (const l of linhas) console.log(`  ${l}`);

  console.log(`\nAdministradores: ${users.length}`);
  for (const u of users) console.log(`  - ${u.email}  (${u.role}${u.active ? "" : ", INATIVO"})`);

  console.log(
    limpo
      ? "\nRESULTADO: o conteúdo é exatamente o original."
      : "\nRESULTADO: há diferenças em relação ao conteúdo original (veja ATENÇÃO acima). Itens SOBRANDO costumam ser de teste.",
  );
}

main()
  .catch((e) => {
    console.error("\nErro ao consultar o banco:", e instanceof Error ? e.message.split("\n").pop() : "desconhecido");
    process.exitCode = 1;
  })
  .finally(() => db.$disconnect());
