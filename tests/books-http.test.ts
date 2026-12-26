/**
 * Teste de ponta a ponta do painel de livros contra o build de PRODUÇÃO (next start),
 * com o cache de 1 hora do site ligado. Antes: `next build` (ver tests/README.md).
 * Envia os formulários como um navegador sem JavaScript faria (campos $ACTION_* do HTML).
 */
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import http from "node:http";
import { existsSync } from "node:fs";
import { after, before, describe, it } from "node:test";
import { DETACH_SERVER, stopServer, waitForServer } from "./server-helpers";

const PORT = 3301, BASE = `http://localhost:${PORT}`;
const EMAIL = "teste-livros@arlivre.test", PASS = "senha-de-teste-12345";
const DB = process.env.DATABASE_URL ?? "postgresql://arlivre:arlivre@localhost:5432/arlivre_test";
const PREFIX = "Zz Http Livro";

let server: ChildProcess;
let output = "";
let cookie = "";
let db: typeof import("../src/server/db").db;
let collectionId: number;
let authorIds: number[];

const unescape = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

/** Campos ocultos (<input type="hidden">) de um trecho de HTML. */
function hiddenFields(html: string): [string, string][] {
  return (html.match(/<input[^>]*type="hidden"[^>]*>/g) ?? []).map((tag) => [
    unescape(/name="([^"]*)"/.exec(tag)![1]),
    unescape(/value="([^"]*)"/.exec(tag)?.[1] ?? ""),
  ]);
}

/** Campos ocultos de ação ($ACTION_*) e demais ocultos do <form> que contém `marker`. */
function formFields(html: string, marker: RegExp): [string, string][] {
  const forms = html.match(/<form[\s\S]*?<\/form>/g) ?? [];
  const form = forms.find((f) => marker.test(f));
  assert.ok(form, `formulário não encontrado (${marker})`);
  const out: [string, string][] = [];
  for (const tag of form.match(/<input[^>]*type="hidden"[^>]*>/g) ?? []) {
    const name = /name="([^"]*)"/.exec(tag)?.[1];
    if (name === undefined) continue;
    out.push([unescape(name), unescape(/value="([^"]*)"/.exec(tag)?.[1] ?? "")]);
  }
  return out;
}

/** Resposta crua: confere quantos cabeçalhos Location chegam (o fetch junta os repetidos). */
const rawGet = (path: string) =>
  new Promise<{ status: number; locations: string[] }>((resolve, reject) => {
    http
      .get(BASE + path, (res) => {
        const locations: string[] = [];
        for (let i = 0; i < res.rawHeaders.length; i += 2) {
          if (res.rawHeaders[i].toLowerCase() === "location") locations.push(res.rawHeaders[i + 1]);
        }
        res.resume();
        resolve({ status: res.statusCode ?? 0, locations });
      })
      .on("error", reject);
  });

const get = (path: string, opts: RequestInit & { auth?: boolean } = {}) =>
  fetch(BASE + path, {
    redirect: "manual",
    ...opts,
    headers: { ...(opts.auth === false ? {} : { Cookie: cookie }), ...(opts.headers as object) },
  });

async function post(path: string, fields: [string, string][], over: Record<string, string> = {}, auth = true) {
  const fd = new FormData();
  const seen = new Set<string>();
  for (const [k, v] of fields) {
    if (k in over) continue;
    fd.append(k, v);
    seen.add(k);
  }
  for (const [k, v] of Object.entries(over)) if (v !== "__omit__") fd.set(k, v);
  return fetch(BASE + path, {
    method: "POST",
    body: fd,
    redirect: "manual",
    headers: { Origin: BASE, ...(auth ? { Cookie: cookie } : {}) },
  });
}

const bookRow = (title: string) => db.book.findFirst({ where: { title }, include: { authors: { orderBy: { position: "asc" } } } });

function newBookFields(title: string, extra: Record<string, string> = {}): Record<string, string> {
  return {
    title,
    description: "Descrição de teste.",
    year: "2025",
    pages: "88",
    price: "42,50",
    coverImage: "/img/teste.jpg",
    buyUrl: "",
    whatsappUrl: "",
    collectionId: String(collectionId),
    published: "on",
    authorsJson: JSON.stringify([
      { authorId: authorIds[0], role: "AUTHOR" },
      { authorId: authorIds[1], role: "ORGANIZER" },
    ]),
    ...extra,
  };
}

async function assertPortFree() {
  const busy = await fetch(BASE).then(() => true, () => false);
  assert.ok(!busy, `a porta ${PORT} já está em uso: há um servidor antigo rodando (feche-o antes de testar)`);
}

before(async () => {
  assert.ok(existsSync(".next/BUILD_ID"), "faça o build antes: npx next build");
  Object.assign(process.env, {
    DATABASE_URL: DB,
    DIRECT_URL: DB,
    NEXTAUTH_SECRET: "0123456789012345678901234567890123456789",
    NEXTAUTH_URL: BASE,
  });
  db = (await import("../src/server/db")).db;
  const { hashPassword } = await import("../src/server/auth/password");
  collectionId = (await db.collection.findFirstOrThrow()).id;
  authorIds = (await db.author.findMany({ take: 3, orderBy: { id: "asc" } })).map((a) => a.id);
  await db.book.deleteMany({ where: { title: { startsWith: PREFIX } } });
  await db.user.deleteMany({ where: { email: EMAIL } });
  await db.user.create({ data: { email: EMAIL, passwordHash: await hashPassword(PASS), role: "ADMIN", active: true } });

  await assertPortFree();
  // Processo próprio (detached) para encerrar o servidor INTEIRO no fim: matar só o "npx" deixaria o
  // next-server vivo na porta, e a próxima execução falaria com um servidor antigo.
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: { ...process.env, NODE_ENV: "production" } as NodeJS.ProcessEnv,
    stdio: ["ignore", "pipe", "pipe"],
    detached: DETACH_SERVER,
    windowsHide: true,
  });
  server.stdout!.on("data", (d) => (output += d));
  server.stderr!.on("data", (d) => (output += d));
  await waitForServer({ url: `${BASE}/login`, child: server, getOutput: () => output, timeoutMs: 30_000 });

  const csrfRes = await fetch(`${BASE}/api/auth/csrf`);
  const jar = csrfRes.headers.getSetCookie().map((c) => c.split(";")[0]);
  const { csrfToken } = (await csrfRes.json()) as { csrfToken: string };
  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST",
    redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: jar.join("; ") },
    body: new URLSearchParams({ csrfToken, email: EMAIL, password: PASS, json: "true" }),
  });
  cookie = [...jar, ...res.headers.getSetCookie().map((c) => c.split(";")[0])].join("; ");
  assert.match(cookie, /session-token/, "login não gerou sessão");
});

after(async () => {
  stopServer(server);
  try {
    await db?.book.deleteMany({ where: { title: { startsWith: PREFIX } } });
    await db?.user.deleteMany({ where: { email: EMAIL } });
  } finally {
    await db?.$disconnect();
  }
});

describe("site público: endereços dos livros", () => {
  it("a home e a coleção linkam pelo slug, nunca pelo ID", async () => {
    const home = await (await get("/", { auth: false })).text();
    // a home mostra só lançamentos, Série Vírus e Revista: o livro 100 não precisa estar nela
    assert.match(home, /href="\/livro\/[a-z]/);
    assert.ok(!/href="\/livro\/\d+"/.test(home), "sobrou link com ID");
    const col = await db.collection.findFirstOrThrow({ where: { books: { some: { id: 100 } } } });
    const colHtml = await (await get(`/colecoes/${col.slug}`, { auth: false })).text();
    assert.ok(colHtml.includes('href="/livro/bebete-bezos"'));
    assert.ok(!/href="\/livro\/\d+"/.test(colHtml));
  });

  it("URL antiga /livro/100 redireciona (308) para /livro/bebete-bezos, com UM só Location, em toda requisição", async () => {
    for (let i = 0; i < 3; i++) {
      const r = await rawGet("/livro/100");
      assert.equal(r.status, 308);
      assert.deepEqual(r.locations, ["/livro/bebete-bezos"], `requisição ${i + 1}`);
    }
  });

  it("todos os 22 livros antigos: ID antigo redireciona e o slug abre", async () => {
    const rows = await db.book.findMany({ where: { id: { gte: 100, lte: 121 } } });
    assert.equal(rows.length, 22);
    for (const b of rows) {
      const old = await rawGet(`/livro/${b.id}`);
      assert.equal(old.status, 308, `/livro/${b.id}`);
      assert.deepEqual(old.locations, [`/livro/${b.slug}`]);
      assert.equal((await get(`/livro/${b.slug}`, { auth: false })).status, 200, b.slug);
    }
  });

  it("slug ou ID inexistente: 404", async () => {
    assert.equal((await get("/livro/nao-existe-mesmo", { auth: false })).status, 404);
    assert.equal((await get("/livro/999999", { auth: false })).status, 404);
  });
});

describe("painel de livros: acesso", () => {
  for (const path of ["/admin/livros", "/admin/livros/novo", "/admin/livros/100"]) {
    it(`sem login, ${path} manda para o login`, async () => {
      const r = await get(path, { auth: false });
      assert.ok([302, 307].includes(r.status), String(r.status));
      assert.match(r.headers.get("location") ?? "", /\/login/);
    });
  }

  it("logado: lista os livros, com ações", async () => {
    const r = await get("/admin/livros");
    assert.equal(r.status, 200);
    assert.equal(r.headers.get("cache-control"), "no-store");
    const html = await r.text();
    assert.ok(html.includes("Bebete Bezos"));
    assert.ok(html.includes("Cadastrar livro") && html.includes("Esconder") && html.includes("Excluir"));
  });

  it("logado: formulário de edição vem preenchido; id inexistente dá 404", async () => {
    const html = await (await get("/admin/livros/100")).text();
    assert.ok(html.includes('value="Bebete Bezos"') && html.includes("/livro/bebete-bezos"));
    assert.equal((await get("/admin/livros/99999999")).status, 404);
    assert.equal((await get("/admin/livros/abc")).status, 404);
  });
});

describe("painel de livros: cadastrar, editar, esconder, esgotar, excluir (site atualiza na hora)", () => {
  const title = `${PREFIX} Ação Ñandú`;
  const slug = "zz-http-livro-acao-nandu";
  let id: number;

  it("antes: o livro não existe no site (e as páginas ficam em cache)", async () => {
    assert.equal((await get(`/livro/${slug}`, { auth: false })).status, 404);
    assert.ok(!(await (await get("/", { auth: false })).text()).includes(slug));
  });

  it("cadastrar: valida, cria com slug, redireciona e a home mostra NA HORA", async () => {
    const html = await (await get("/admin/livros/novo")).text();
    const fields = formFields(html, /name="title"/);
    assert.ok(fields.some(([k]) => k.startsWith("$ACTION")), "sem campos de ação no formulário");

    const r = await post("/admin/livros/novo", fields, newBookFields(title));
    assert.equal(r.status, 303, await r.text().then((t) => t.slice(0, 200)));
    assert.match(r.headers.get("location")!, /\/admin\/livros\?aviso=criado/);

    const row = await bookRow(title);
    assert.ok(row);
    id = row!.id;
    assert.equal(row!.slug, slug);
    assert.equal(row!.priceCents, 4250);
    assert.ok(id > 121);
    assert.deepEqual(row!.authors.map((a) => [a.authorId, a.role]), [
      [authorIds[0], "AUTHOR"],
      [authorIds[1], "ORGANIZER"],
    ]);

    // o cache de 1 hora NÃO pode esconder o livro novo
    const home = await (await get("/", { auth: false })).text();
    assert.ok(home.includes(`href="/livro/${slug}"`), "home não atualizou");
    const page = await get(`/livro/${slug}`, { auth: false });
    assert.equal(page.status, 200);
    assert.ok((await page.text()).includes("Ação Ñandú"));
    const col = await db.collection.findUniqueOrThrow({ where: { id: collectionId } });
    assert.ok((await (await get(`/colecoes/${col.slug}`, { auth: false })).text()).includes(`href="/livro/${slug}"`));
    // livros novos não têm URL numérica: o ID sozinho não abre nada
    assert.equal((await get(`/livro/${id}`, { auth: false })).status, 404);
  });

  it("cadastrar com erro: não cria nada e mostra a mensagem", async () => {
    const fields = formFields(await (await get("/admin/livros/novo")).text(), /name="title"/);
    const before = await db.book.count();
    const r = await post("/admin/livros/novo", fields, newBookFields(`${PREFIX} Erro`, { title: "  " }));
    assert.equal(r.status, 200);
    assert.match(await r.text(), /Título: /);
    const rp = await post("/admin/livros/novo", fields, newBookFields(`${PREFIX} Erro`, { price: "abc" }));
    assert.match(await rp.text(), /Preço inválido/);
    const r2 = await post("/admin/livros/novo", fields, newBookFields(`${PREFIX} Erro`, { coverImage: "javascript:alert(1)" }));
    assert.match(await r2.text(), /Capa: /);
    assert.equal(await db.book.count(), before);
  });

  it("mesmo título de novo: slug -2", async () => {
    const fields = formFields(await (await get("/admin/livros/novo")).text(), /name="title"/);
    const r = await post("/admin/livros/novo", fields, newBookFields(title));
    assert.equal(r.status, 303);
    const rows = await db.book.findMany({ where: { title }, orderBy: { id: "asc" } });
    assert.deepEqual(rows.map((b) => b.slug), [slug, `${slug}-2`]);
    await db.book.delete({ where: { id: rows[1].id } });
  });

  it("sem login, o POST do formulário não cria nada", async () => {
    const fields = formFields(await (await get("/admin/livros/novo")).text(), /name="title"/);
    const before = await db.book.count();
    const r = await post("/admin/livros/novo", fields, newBookFields(`${PREFIX} Intruso`), false);
    assert.notEqual(r.status, 200);
    assert.equal(await db.book.count(), before);
    assert.equal(await bookRow(`${PREFIX} Intruso`), null);
  });

  it("editar: mantém o endereço, atualiza dados, autores e esgotado — e o site muda na hora", async () => {
    const fields = formFields(await (await get(`/admin/livros/${id}`)).text(), /name="title"/);
    assert.ok(fields.some(([k, v]) => k === "id" && v === String(id)));
    const r = await post(
      `/admin/livros/${id}`,
      fields,
      newBookFields(`${PREFIX} Ação Ñandú Editado`, {
        price: "75,50",
        soldOut: "on",
        authorsJson: JSON.stringify([{ authorId: authorIds[2], role: "ORGANIZER" }]),
      }),
    );
    assert.equal(r.status, 303);
    assert.match(r.headers.get("location")!, /aviso=salvo/);
    const row = await db.book.findUniqueOrThrow({ where: { id }, include: { authors: true } });
    assert.equal(row.slug, slug, "slug não pode mudar na edição");
    assert.equal(row.title, `${PREFIX} Ação Ñandú Editado`);
    assert.equal(row.priceCents, 7550);
    assert.equal(row.soldOut, true);
    assert.deepEqual(row.authors.map((a) => [a.authorId, a.role]), [[authorIds[2], "ORGANIZER"]]);
    const html = await (await get(`/livro/${slug}`, { auth: false })).text();
    assert.ok(html.includes("Editado") && html.includes("ESGOTADO"), "página do livro não atualizou");
  });

  it("marcar disponível e esgotado pela lista: o site muda na hora", async () => {
    const formWith = async (label: RegExp) => {
      const html = await (await get("/admin/livros")).text();
      const forms = html.match(/<form[\s\S]*?<\/form>/g)!.filter((f) => new RegExp(`name="id" value="${id}"`).test(f) && label.test(f));
      assert.equal(forms.length, 1, String(label));
      return hiddenFields(forms[0]);
    };
    // depois da edição o livro está esgotado
    assert.equal((await db.book.findUniqueOrThrow({ where: { id } })).soldOut, true);
    assert.equal((await post("/admin/livros", await formWith(/Marcar disponível/))).status, 303);
    assert.equal((await db.book.findUniqueOrThrow({ where: { id } })).soldOut, false);
    assert.ok(!(await (await get(`/livro/${slug}`, { auth: false })).text()).includes("ESGOTADO"), "página ainda mostra ESGOTADO");

    assert.equal((await post("/admin/livros", await formWith(/Marcar esgotado/))).status, 303);
    assert.equal((await db.book.findUniqueOrThrow({ where: { id } })).soldOut, true);
    assert.ok((await (await get(`/livro/${slug}`, { auth: false })).text()).includes("ESGOTADO"), "página não mostra ESGOTADO");
    await db.book.update({ where: { id }, data: { soldOut: false } });
  });

  it("esconder: some do site na hora; mostrar: volta", async () => {
    const find = async () => {
      const html = await (await get("/admin/livros")).text();
      const forms = html.match(/<form[\s\S]*?<\/form>/g)!.filter((f) => new RegExp(`name="id" value="${id}"`).test(f));
      return forms; // [esconder, esgotado, excluir]
    };
    const fieldsOf = (form: string) => formFields(form, /./);
    const [hideForm] = await find();
    assert.ok(/Esconder/.test(hideForm));
    const fields = [...(hideForm.match(/<input[^>]*type="hidden"[^>]*>/g) ?? [])].map((tag) => [
      unescape(/name="([^"]*)"/.exec(tag)![1]),
      unescape(/value="([^"]*)"/.exec(tag)?.[1] ?? ""),
    ]) as [string, string][];
    void fieldsOf;

    assert.equal((await post("/admin/livros", fields)).status, 303);
    assert.equal((await db.book.findUniqueOrThrow({ where: { id } })).published, false);
    assert.equal((await get(`/livro/${slug}`, { auth: false })).status, 404, "livro escondido ainda aparece");
    assert.ok(!(await (await get("/", { auth: false })).text()).includes(slug), "home ainda mostra o escondido");
    assert.ok((await (await get("/admin/livros")).text()).includes("Escondido"), "painel deve marcar como escondido");

    const [showForm] = await find();
    assert.ok(/Mostrar/.test(showForm));
    const f2 = [...(showForm.match(/<input[^>]*type="hidden"[^>]*>/g) ?? [])].map((tag) => [
      unescape(/name="([^"]*)"/.exec(tag)![1]),
      unescape(/value="([^"]*)"/.exec(tag)?.[1] ?? ""),
    ]) as [string, string][];
    assert.equal((await post("/admin/livros", f2)).status, 303);
    assert.equal((await get(`/livro/${slug}`, { auth: false })).status, 200);
  });

  it("excluir: apaga de vez e o site atualiza na hora", async () => {
    const html = await (await get("/admin/livros")).text();
    const forms = html.match(/<form[\s\S]*?<\/form>/g)!.filter((f) => new RegExp(`name="id" value="${id}"`).test(f) && /Excluir/.test(f));
    assert.equal(forms.length, 1);
    const fields = [...(forms[0].match(/<input[^>]*type="hidden"[^>]*>/g) ?? [])].map((tag) => [
      unescape(/name="([^"]*)"/.exec(tag)![1]),
      unescape(/value="([^"]*)"/.exec(tag)?.[1] ?? ""),
    ]) as [string, string][];
    const r = await post("/admin/livros", fields);
    assert.equal(r.status, 303);
    assert.match(r.headers.get("location")!, /aviso=excluido/);
    assert.equal(await db.book.findUnique({ where: { id } }), null);
    assert.equal((await get(`/livro/${slug}`, { auth: false })).status, 404);
    assert.ok(!(await (await get("/", { auth: false })).text()).includes(slug));
  });

  it("nada vazou nos logs do servidor", () => {
    assert.ok(!/senha-de-teste|passwordHash/i.test(output));
  });
});
