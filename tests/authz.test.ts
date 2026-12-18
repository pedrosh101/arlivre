/**
 * Regressão de autorização (achado 5.2-D da auditoria): garante, lendo o código, que nenhuma
 * página, ação ou rota do painel ficou sem a checagem de login. Não precisa de banco nem de rede.
 * Rodar: npm run test:seguranca
 *
 * A primeira parte lê o projeto de verdade. A segunda prova que o leitor FUNCIONA: dá a ele
 * códigos com defeito (inventados aqui) e confere que cada defeito é apontado.
 */
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, relative } from "node:path";
import { describe, it } from "node:test";
import { scanAuthorization, type Sources } from "./authz-scan";

const ROOT = join(__dirname, "..");

function lerProjeto(): Sources {
  const out: Sources = {};
  const andar = (dir: string) => {
    for (const nome of readdirSync(dir)) {
      const cheio = join(dir, nome);
      if (statSync(cheio).isDirectory()) andar(cheio);
      else if (/\.(ts|tsx)$/.test(nome)) out[relative(ROOT, cheio).split("\\").join("/")] = readFileSync(cheio, "utf8");
    }
  };
  andar(join(ROOT, "src"));
  return out;
}

describe("autorização: o código real do projeto", () => {
  const projeto = lerProjeto();
  const { problems, counts } = scanAuthorization(projeto);

  it("nenhuma página, layout, ação ou rota do painel está sem requireAdmin/getAdmin", () => {
    assert.deepEqual(problems, [], "\n" + problems.join("\n"));
  });

  it("o leitor realmente viu o painel (não passou por estar vazio)", () => {
    // Pisos, não valores exatos: criar uma página nova não quebra o teste, mas deixar de ler
    // as existentes (pasta renomeada, regra quebrada) sim.
    assert.ok(counts.pages >= 14, `páginas vistas: ${counts.pages}`);
    assert.ok(counts.layouts >= 1, `layouts vistos: ${counts.layouts}`);
    assert.ok(counts.actionFiles >= 6, `arquivos de ação vistos: ${counts.actionFiles}`);
    assert.ok(counts.actionFunctions >= 13, `ações vistas: ${counts.actionFunctions}`);
    assert.ok(counts.routes >= 2, `rotas vistas: ${counts.routes}`);
  });
});

// ---------------------------------------------------------------------------------------------
// Prova de que o leitor pega defeitos. Cada caso é um arquivo inventado.
// ---------------------------------------------------------------------------------------------
const OK_PAGE = `import { requireAdmin } from "@/server/auth/session";
export default async function P() { await requireAdmin(); return null; }`;
const OK_ACTIONS = `"use server";
import { requireAdmin } from "@/server/auth/session";
export async function a(f: FormData) { await requireAdmin(); await x(f); }
export async function b() { const u = await requireAdmin(); await y(u); }`;
const OK_ROUTE = `import { getAdmin } from "@/server/auth/session";
export async function POST(req: Request) {
  const admin = await getAdmin();
  if (!admin) return new Response("no", { status: 401 });
  return new Response("ok");
}`;

const com = (extra: Sources): Sources => ({
  "src/app/admin/page.tsx": OK_PAGE,
  "src/app/admin/livros/actions.ts": OK_ACTIONS,
  "src/app/api/admin/upload/route.ts": OK_ROUTE,
  ...extra,
});

const problemas = (extra: Sources) => scanAuthorization(com(extra)).problems;

describe("autorização: o leitor aponta cada tipo de defeito", () => {
  it("base de exemplo, sem defeito, passa", () => {
    assert.deepEqual(problemas({}), []);
  });

  it("página sem requireAdmin", () => {
    const p = problemas({ "src/app/admin/novo/page.tsx": `export default async function P() { return null; }` });
    assert.equal(p.length, 1);
    assert.match(p[0], /novo\/page\.tsx/);
  });

  it("página que só cita requireAdmin em comentário ou texto", () => {
    const p = problemas({
      "src/app/admin/novo/page.tsx": `// requireAdmin()
export default async function P() { const s = "await requireAdmin()"; await outra(); return s; }`,
    });
    assert.equal(p.length, 1);
  });

  it("página com outro await antes do requireAdmin", () => {
    const p = problemas({
      "src/app/admin/novo/page.tsx": `import { requireAdmin } from "@/server/auth/session";
export default async function P({ params }: any) { const { id } = await params; await requireAdmin(); return id; }`,
    });
    assert.equal(p.length, 1);
    assert.match(p[0], /primeiro await/);
  });

  it("página que não é async", () => {
    const p = problemas({ "src/app/admin/novo/page.tsx": `export default function P() { return null; }` });
    assert.equal(p.length, 1);
    assert.match(p[0], /async/);
  });

  it("requireAdmin dentro de if (pode ser pulado)", () => {
    const p = problemas({
      "src/app/admin/novo/page.tsx": `export default async function P({ q }: any) { if (q) { await requireAdmin(); } return null; }`,
    });
    assert.equal(p.length, 1);
    assert.match(p[0], /pode ser pulado/);
  });

  it("requireAdmin chamado sem await", () => {
    const p = problemas({
      "src/app/admin/novo/page.tsx": `export default async function P() { requireAdmin(); await x(); return null; }`,
    });
    assert.equal(p.length, 1);
  });

  it("layout sem requireAdmin", () => {
    const p = problemas({ "src/app/admin/layout.tsx": `export default async function L({ children }: any) { return children; }` });
    assert.equal(p.length, 1);
  });

  it("export default em arrow function também é lido", () => {
    const p = problemas({ "src/app/admin/novo/page.tsx": `export default async () => { await x(); return null; };` });
    assert.equal(p.length, 1);
  });

  it("ação com função exportada sem requireAdmin", () => {
    const p = problemas({
      "src/app/admin/autores/actions.ts": `"use server";
export async function ok() { await requireAdmin(); }
export async function esquecida(f: FormData) { await db.x(f); }`,
    });
    assert.equal(p.length, 1);
    assert.match(p[0], /esquecida/);
  });

  it("ação com requireAdmin depois de outro await", () => {
    const p = problemas({
      "src/app/admin/autores/actions.ts": `"use server";
export async function a(f: FormData) { const id = await parse(f); await requireAdmin(); return id; }`,
    });
    assert.equal(p.length, 1);
  });

  it("ação exportada como const arrow", () => {
    const p = problemas({
      "src/app/admin/autores/actions.ts": `"use server";
export const a = async (f: FormData) => { await db.x(f); };`,
    });
    assert.equal(p.length, 1);
    assert.match(p[0], /ação a:/);
  });

  it("arquivo 'use server' com nome diferente de actions.ts também é verificado", () => {
    const p = problemas({
      "src/app/admin/autores/salvar.ts": `"use server";
export async function a() { await db.x(); }`,
    });
    assert.equal(p.length, 1);
  });

  it("'export { a }' em arquivo 'use server' é recusado (escaparia da checagem)", () => {
    const p = problemas({
      "src/app/admin/autores/actions.ts": `"use server";
async function a() { await db.x(); }
export { a };`,
    });
    assert.ok(p.length >= 1);
  });

  it("'use server' fora do painel", () => {
    const p = problemas({
      "src/app/contato/actions.ts": `"use server";
export async function enviar() { await requireAdmin(); }`,
    });
    assert.equal(p.length, 1);
    assert.match(p[0], /fora de src\/app\/admin/);
  });

  it("ação embutida ('use server' dentro de função), em qualquer pasta", () => {
    const p = problemas({
      "src/app/admin/novo/page.tsx": `export default async function P() {
  await requireAdmin();
  async function salvar() { "use server"; await db.x(); }
  return salvar;
}`,
    });
    assert.equal(p.length, 1);
    assert.match(p[0], /embutida/);
  });

  it("rota do painel sem checagem", () => {
    const p = problemas({
      "src/app/api/admin/apagar/route.ts": `export async function DELETE() { await db.x(); return new Response("ok"); }`,
    });
    assert.equal(p.length, 1);
    assert.match(p[0], /DELETE/);
  });

  it("rota com getAdmin mas sem barrar o null", () => {
    const p = problemas({
      "src/app/api/admin/apagar/route.ts": `export async function POST() {
  const admin = await getAdmin();
  await db.x();
  if (!admin) return new Response("no", { status: 401 });
  return new Response("ok");
}`,
    });
    assert.equal(p.length, 1);
    assert.match(p[0], /if \(!admin\)/);
  });

  it("rota com getAdmin e 'if (!admin)' que não retorna", () => {
    const p = problemas({
      "src/app/api/admin/apagar/route.ts": `export async function POST() {
  const admin = await getAdmin();
  if (!admin) { console.log("x"); }
  return new Response("ok");
}`,
    });
    assert.equal(p.length, 1);
  });

  it("rota com requireAdmin passa", () => {
    assert.deepEqual(
      problemas({ "src/app/api/admin/apagar/route.ts": `export async function DELETE() { await requireAdmin(); return new Response("ok"); }` }),
      [],
    );
  });

  it("rota /api nova fora do painel e fora da lista", () => {
    const p = problemas({ "src/app/api/livros/route.ts": `export async function GET() { return new Response("ok"); }` });
    assert.equal(p.length, 1);
    assert.match(p[0], /ROTAS_API_PUBLICAS/);
  });

  it("a rota pública conhecida (next-auth) é aceita", () => {
    assert.deepEqual(
      problemas({ "src/app/api/auth/[...nextauth]/route.ts": `export const GET = () => new Response("ok");` }),
      [],
    );
  });

  it("arquivos fora de src/ são ignorados", () => {
    assert.deepEqual(problemas({ "scripts/x.ts": `"use server"; export async function a() { await x(); }` }), []);
  });
});
