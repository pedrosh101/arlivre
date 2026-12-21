/**
 * Diagnóstico do banco que os TESTES usam. Não altera nada (só leituras) e não imprime senha.
 *
 *   npx tsx scripts/db-check.ts
 *
 * Por quê existe: o Prisma, com o adaptador do pg, costuma devolver erros de conexão com a
 * mensagem vazia. Aqui cada consulta é feita separada e o erro é aberto (código, causa), com
 * qualquer endereço de banco trocado por ***.
 */
const PADRAO = "postgresql://arlivre:arlivre@localhost:5432/arlivre_test";
const definida = Boolean(process.env.DATABASE_URL);
process.env.DATABASE_URL ||= PADRAO;
process.env.NEXTAUTH_SECRET ||= "0123456789012345678901234567890123456789";
process.env.CLOUDINARY_URL ||= "cloudinary://123456789012345:s3cr3t-abcDEF@testcloud";

const limpa = (t: unknown) =>
  String(t ?? "").replace(/postgres(?:ql)?:\/\/[^\s'"`]+/gi, "postgresql://***").replace(/\s+/g, " ").trim().slice(0, 400);

function abrir(e: unknown) {
  const x = e as { name?: string; code?: string; message?: string; meta?: unknown; cause?: unknown };
  const c = x.cause as { name?: string; code?: string; message?: string; errno?: string; syscall?: string; cause?: unknown } | undefined;
  return {
    tipo: x.name,
    codigoPrisma: x.code,
    mensagem: limpa((x.message ?? "").split("\n").filter((l) => !/^\s*(\d+|→)\s/.test(l)).join(" ")) || "(vazia)",
    meta: limpa(JSON.stringify(x.meta ?? null)),
    causa: c ? { tipo: c.name, codigo: c.code ?? c.errno, syscall: c.syscall, mensagem: limpa(c.message) } : "(sem causa)",
  };
}

async function main() {
  const url = new URL(process.env.DATABASE_URL as string);
  console.log(`DATABASE_URL da sessão: ${definida ? "DEFINIDA" : "NÃO definida (usando o localhost padrão dos testes)"}`);
  console.log(`  host: ${url.hostname}   banco: ${url.pathname.slice(1)}   sslmode: ${url.searchParams.get("sslmode") ?? "(nenhum)"}`);

  const ssl = url.searchParams.get("sslmode");
  if (definida && ssl !== "verify-full") {
    console.log(
      `  DICA: sslmode=${ssl ?? "(nenhum)"}. Troque para sslmode=verify-full na DATABASE_URL e na DIRECT_URL:\n` +
        "        o comportamento de hoje já é esse, mas a escrita explícita some com o aviso do 'pg' e não muda numa versão futura.",
    );
  }

  const { db } = await import("../src/server/db");
  const passos: [string, () => Promise<unknown>][] = [
    ["conexão e identidade", () => db.$queryRawUnsafe("select current_database()::text as banco, current_user::text as papel")],
    ["tabelas do schema public", () => db.$queryRawUnsafe("select table_name::text as tabela from information_schema.tables where table_schema = 'public' order by 1")],
    ["contar usuários (User)", () => db.user.count()],
    ["contar livros (Book)", () => db.book.count()],
    ["contar autores (Author)", () => db.author.count()],
  ];
  for (const [nome, fn] of passos) {
    try {
      const r = await fn();
      console.log(`OK     ${nome}: ${limpa(JSON.stringify(r, (_k, v) => (typeof v === "bigint" ? Number(v) : v)))}`);
    } catch (e) {
      console.log(`FALHA  ${nome}:\n${JSON.stringify(abrir(e), null, 2).replace(/^/gm, "         ")}`);
    }
  }

  // Este usuário do banco consegue mexer na ESTRUTURA (criar/alterar tabelas)? O site não deveria.
  // Cada tentativa roda dentro de uma transação que é sempre desfeita: nada é gravado.
  const sondas: [string, string][] = [
    ["criar tabela", "CREATE TABLE _sonda_arlivre (x int)"],
    ["alterar tabela", 'ALTER TABLE "Author" ADD COLUMN _sonda_arlivre int'],
  ];
  const conseguiu: string[] = [];
  for (const [nome, sql] of sondas) {
    let executou = false;
    try {
      await db.$transaction(async (tx) => {
        await tx.$executeRawUnsafe("SET LOCAL lock_timeout = '2s'");
        await tx.$executeRawUnsafe(sql);
        executou = true;
        throw new Error("desfazer"); // força o rollback
      });
    } catch {
      // esperado: ou foi negado, ou nós mesmos desfizemos
    }
    if (executou) conseguiu.push(nome);
  }
  if (conseguiu.length === 0) {
    console.log("OK     estrutura protegida: este usuário do banco NÃO consegue criar nem alterar tabelas");
  } else {
    console.log(
      `ATENÇÃO  este usuário do banco consegue: ${conseguiu.join(" e ")}. É o usuário dono do banco.\n` +
        "         Para o SITE (DATABASE_URL) o ideal é um usuário só com leitura/gravação de dados:\n" +
        "         veja scripts/neon-app-role.sql. Para migrations (DIRECT_URL) o dono é o certo.",
    );
  }
  await db.$disconnect();
}

main().catch((e) => {
  console.log("FALHA geral:", JSON.stringify(abrir(e), null, 2));
  process.exitCode = 1;
});
