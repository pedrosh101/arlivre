/**
 * Ponta a ponta do painel de autores, coleções e notícias contra o build de PRODUÇÃO
 * (next start, cache de 1 hora ligado). Antes: `npx next build`.
 * Os formulários são enviados como um navegador sem JavaScript faria (campos $ACTION_* do HTML).
 */
import assert from "node:assert/strict";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync } from "node:fs";
import http from "node:http";
import { after, before, describe, it } from "node:test";
import { DETACH_SERVER, stopServer, waitForServer } from "./server-helpers";

const PORT = 3302, BASE = `http://localhost:${PORT}`;
const EMAIL = "teste-painel@arlivre.test", PASS = "senha-de-teste-12345";
const DB = process.env.DATABASE_URL ?? "postgresql://arlivre:arlivre@localhost:5432/arlivre_test";
const P = "Zz Http";

let server: ChildProcess;
let output = "";
let cookie = "";
let db: typeof import("../src/server/db").db;

const unesc = (s: string) =>
  s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&#39;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

const forms = (html: string) => html.match(/<form[\s\S]*?<\/form>/g) ?? [];
function hidden(formHtml: string): [string, string][] {
  return (formHtml.match(/<input[^>]*type="hidden"[^>]*>/g) ?? []).map((tag) => [
    unesc(/name="([^"]*)"/.exec(tag)![1]),
    unesc(/value="([^"]*)"/.exec(tag)?.[1] ?? ""),
  ]);
}
/** Campos ocultos do formulário que contém todos os `markers`. */
function formWith(html: string, ...markers: (RegExp | string)[]): [string, string][] {
  const f = forms(html).find((x) => markers.every((m) => (typeof m === "string" ? x.includes(m) : m.test(x))));
  assert.ok(f, `formulário não encontrado: ${markers.join(" + ")}`);
  return hidden(f);
}

/**
 * Itens do menu "Coleções" que o servidor entregou ao componente da barra (payload do Next).
 * O dropdown só entra no HTML quando é aberto, então o que vale provar é o dado que chega nele.
 */
function menuItems(html: string): { slug: string; label: string }[] {
  const out: { slug: string; label: string }[] = [];
  const re = /\\?"slug\\?":\\?"([^"\\]+)\\?",\\?"label\\?":\\?"((?:[^"\\]|\\u[0-9a-fA-F]{4})*)\\?"/g;
  for (const m of html.matchAll(re)) out.push({ slug: m[1], label: JSON.parse(`"${m[2]}"`) });
  return out;
}
const visibleHtml = (html: string) => html.replace(/<script[\s\S]*?<\/script>/g, "");

const get = (path: string, auth = true) =>
  fetch(BASE + path, { redirect: "manual", headers: auth ? { Cookie: cookie } : {} });
const text = async (path: string, auth = true) => (await get(path, auth)).text();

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

async function post(path: string, fields: [string, string][], over: Record<string, string> = {}, auth = true) {
  const fd = new FormData();
  for (const [k, v] of fields) if (!(k in over)) fd.append(k, v);
  for (const [k, v] of Object.entries(over)) if (v !== "__omit__") fd.set(k, v);
  return fetch(BASE + path, { method: "POST", body: fd, redirect: "manual", headers: { Origin: BASE, ...(auth ? { Cookie: cookie } : {}) } });
}

async function assertPortFree() {
  const busy = await fetch(BASE).then(() => true, () => false);
  assert.ok(!busy, `a porta ${PORT} já está em uso: há um servidor antigo rodando (feche-o antes de testar)`);
}

async function cleanup() {
  await db.book.deleteMany({ where: { title: { startsWith: P } } });
  await db.collection.deleteMany({ where: { title: { startsWith: P } } });
  await db.author.deleteMany({ where: { name: { startsWith: P } } });
  await db.article.deleteMany({ where: { title: { startsWith: P } } });
}

before(async () => {
  assert.ok(existsSync(".next/BUILD_ID"), "faça o build antes: npx next build");
  Object.assign(process.env, { DATABASE_URL: DB, DIRECT_URL: DB, NEXTAUTH_SECRET: "0123456789012345678901234567890123456789", NEXTAUTH_URL: BASE });
  db = (await import("../src/server/db")).db;
  const { hashPassword } = await import("../src/server/auth/password");
  await cleanup();
  await db.user.deleteMany({ where: { email: EMAIL } });
  await db.user.create({ data: { email: EMAIL, passwordHash: await hashPassword(PASS), role: "ADMIN", active: true } });

  await assertPortFree();
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-p", String(PORT)], {
    env: { ...process.env, NODE_ENV: "production" } as NodeJS.ProcessEnv,
    stdio: ["ignore", "pipe", "pipe"],
    detached: DETACH_SERVER,
    windowsHide: true,
  });
  server.stdout!.on("data", (d) => (output += d));
  server.stderr!.on("data", (d) => (output += d));
  await waitForServer({ url: `${BASE}/login`, child: server, getOutput: () => output, timeoutMs: 30_000 });
  const csrf = await fetch(`${BASE}/api/auth/csrf`);
  const jar = csrf.headers.getSetCookie().map((c) => c.split(";")[0]);
  const { csrfToken } = (await csrf.json()) as { csrfToken: string };
  const res = await fetch(`${BASE}/api/auth/callback/credentials`, {
    method: "POST", redirect: "manual",
    headers: { "Content-Type": "application/x-www-form-urlencoded", Cookie: jar.join("; ") },
    body: new URLSearchParams({ csrfToken, email: EMAIL, password: PASS, json: "true" }),
  });
  cookie = [...jar, ...res.headers.getSetCookie().map((c) => c.split(";")[0])].join("; ");
  assert.match(cookie, /session-token/, "login não gerou sessão");
});

after(async () => {
  stopServer(server);
  try {
    await cleanup();
    await db?.user.deleteMany({ where: { email: EMAIL } });
  } finally {
    await db?.$disconnect();
  }
});

describe("site público: menu e endereços das notícias", () => {
  it("o menu vem do banco, com os rótulos de antes, na ordem; o Vírus fica de fora e continua como link fixo", async () => {
    const html = await text("/", false);
    const items = menuItems(html);
    assert.deepEqual(items.slice(0, 4).map((m) => [m.slug, m.label]), [
      ["narrar-cartografar", "Narrar, Cartografar (Narrativas)"],
      ["mutacoes-em-tempo-presente", "Mutações em Tempo Presente (Ensaios)"],
      ["ambulante", "Ambulante (Escritas Performáticas)"],
      ["poesia-vida-linguagem", "Poesia, Vida, Linguagem"],
    ]);
    assert.ok(!items.some((m) => m.slug === "virus"), "o Vírus não pode estar no dropdown");
    assert.ok(html.includes('href="/colecoes/virus"') && html.includes("Série Vírus (Editora Córrego)"));
  });

  it("URLs antigas /noticias/1 e /noticias/2 redirecionam (308) com UM só Location", async () => {
    for (const id of [1, 2]) {
      const a = await db.article.findUniqueOrThrow({ where: { id } });
      for (let i = 0; i < 2; i++) {
        const r = await rawGet(`/noticias/${id}`);
        assert.equal(r.status, 308);
        assert.deepEqual(r.locations, [`/noticias/${a.slug}`]);
      }
      assert.equal((await get(`/noticias/${a.slug}`, false)).status, 200);
    }
  });

  it("home e revista linkam notícias pelo slug, nunca pelo ID", async () => {
    for (const path of ["/", "/revista"]) {
      const html = await text(path, false);
      assert.ok(!/href="\/noticias\/\d+"/.test(html), path);
    }
    assert.ok((await text("/", false)).includes('href="/noticias/devir-teatro"'));
  });

  it("slug ou ID inexistente: 404", async () => {
    assert.equal((await get("/noticias/nao-existe", false)).status, 404);
    assert.equal((await get("/noticias/99999", false)).status, 404);
  });
});

describe("acesso", () => {
  for (const path of ["/admin/autores", "/admin/autores/novo", "/admin/autores/1", "/admin/colecoes", "/admin/colecoes/novo", "/admin/colecoes/1", "/admin/noticias", "/admin/noticias/novo", "/admin/noticias/1"]) {
    it(`sem login, ${path} manda para o login`, async () => {
      const r = await get(path, false);
      assert.ok([302, 307].includes(r.status), String(r.status));
      assert.match(r.headers.get("location") ?? "", /\/login/);
    });
  }
  it("logado: as três listas abrem e os ids inexistentes dão 404", async () => {
    for (const path of ["/admin/autores", "/admin/colecoes", "/admin/noticias"]) assert.equal((await get(path)).status, 200, path);
    for (const path of ["/admin/autores/99999999", "/admin/colecoes/99999999", "/admin/noticias/99999999", "/admin/autores/abc"]) {
      assert.equal((await get(path)).status, 404, path);
    }
  });
  it("sem login, o POST não cria nada", async () => {
    const f = formWith(await text("/admin/autores/novo"), /name="name"/);
    const before = await db.author.count();
    const r = await post("/admin/autores/novo", f, { name: `${P} Intruso` }, false);
    assert.notEqual(r.status, 200);
    assert.equal(await db.author.count(), before);
  });
});

describe("coleções: o menu do site atualiza na hora", () => {
  const title = `${P} Coleção Ñ`;
  const slug = "zz-http-colecao-n";
  let id: number;
  const body = (extra: Record<string, string> = {}) => ({ title, description: "Texto da coleção.", sortOrder: "900", menuLabel: "Rótulo Zz (Teste)", inMenu: "on", ...extra });

  it("cadastrar: cria com slug; o link e o texto aparecem no menu da home imediatamente", async () => {
    assert.ok(!menuItems(await text("/", false)).some((m) => m.slug === slug)); // esquenta o cache da home
    const f = formWith(await text("/admin/colecoes/novo"), /name="title"/);
    const r = await post("/admin/colecoes/novo", f, body());
    assert.equal(r.status, 303);
    assert.match(r.headers.get("location")!, /aviso=criado/);
    const row = await db.collection.findFirstOrThrow({ where: { title } });
    id = row.id;
    assert.equal(row.slug, slug);
    assert.equal(row.menuLabel, "Rótulo Zz (Teste)");
    const item = menuItems(await text("/", false)).find((m) => m.slug === slug);
    assert.ok(item, "menu não atualizou");
    assert.equal(item.label, "Rótulo Zz (Teste)");
    assert.equal((await get(`/colecoes/${slug}`, false)).status, 200);
  });

  it("o novo item entra na posição da 'ordem' (depois das coleções com ordem menor)", async () => {
    const order = menuItems(await text("/", false)).map((m) => m.slug);
    assert.ok(order.indexOf("poesia-vida-linguagem") < order.indexOf(slug), order.join(","));
    assert.ok(order.indexOf(slug) >= 0);
  });

  it("editar: slug não muda; tirar do menu some na hora; recolocar volta", async () => {
    const f = formWith(await text(`/admin/colecoes/${id}`), /name="title"/);
    assert.ok(f.some(([k, v]) => k === "id" && v === String(id)));
    assert.equal((await post(`/admin/colecoes/${id}`, f, body({ title: `${title} Editada`, inMenu: "__omit__" }))).status, 303);
    const row = await db.collection.findUniqueOrThrow({ where: { id } });
    assert.equal(row.slug, slug);
    assert.equal(row.title, `${title} Editada`);
    assert.equal(row.inMenu, false);
    assert.ok(!menuItems(await text("/", false)).some((m) => m.slug === slug), "ainda está no menu");
    assert.equal((await get(`/colecoes/${slug}`, false)).status, 200, "a página continua existindo");

    await post(`/admin/colecoes/${id}`, f, body({ title: `${title} Editada` }));
    assert.ok(menuItems(await text("/", false)).some((m) => m.slug === slug), "não voltou ao menu");
  });

  it("erros de formulário não criam nada", async () => {
    const f = formWith(await text("/admin/colecoes/novo"), /name="title"/);
    const before = await db.collection.count();
    const r1 = await post("/admin/colecoes/novo", f, body({ title: "  " }));
    assert.equal(r1.status, 200);
    assert.match(await r1.text(), /Título: /);
    assert.match(await (await post("/admin/colecoes/novo", f, body({ sortOrder: "x" }))).text(), /Ordem: /);
    assert.equal(await db.collection.count(), before);
  });

  it("excluir coleção com livros é bloqueado, com mensagem montada pelo servidor", async () => {
    const au = await db.author.findFirstOrThrow();
    const { createBook } = await import("../src/server/services/book-admin");
    const book = await createBook({
      title: `${P} Livro Col`, description: "d", year: 2024, coverImage: "/img/x.jpg", soldOut: false, published: true,
      collectionId: id, authors: [{ authorId: au.id, role: "AUTHOR" }],
    });
    const list = await text("/admin/colecoes");
    assert.ok(!forms(list).some((f) => f.includes(`name="id" value="${id}"`) && f.includes("Excluir")), "botão excluir não deveria aparecer");
    assert.ok(list.includes("Tem livros: não pode excluir"));

    // mesmo forçando o POST (com os campos de outro botão excluir), o servidor recusa
    const another = await db.collection.create({ data: { slug: "zz-http-vazia", title: `${P} Vazia`, description: "d", inMenu: false } });
    const delFields = formWith(await text("/admin/colecoes"), `name="id" value="${another.id}"`, "Excluir");
    const r = await post("/admin/colecoes", delFields, { id: String(id) });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), `/admin/colecoes?erro=em-uso&ref=${id}`);
    assert.ok(await db.collection.findUnique({ where: { id } }), "não pode ter apagado");
    const msg = await text(`/admin/colecoes?erro=em-uso&ref=${id}`);
    assert.ok(msg.includes("tem 1 livro. Mude-o para outra coleção"), "mensagem de bloqueio ausente");
    await db.book.delete({ where: { id: book.id } });
  });

  it("?erro= só aceita códigos fixos: texto qualquer na URL não aparece", async () => {
    const html = visibleHtml(await text("/admin/colecoes?erro=%3Cscript%3Ealert(1)%3C%2Fscript%3E&ref=1"));
    assert.ok(!html.includes("alert(1)"), "texto da URL apareceu na página");
    assert.ok(!/role="alert"/.test(html), "código desconhecido não gera aviso de erro");
    const gen = await text("/admin/colecoes?erro=em-uso&ref=999999");
    assert.ok(gen.includes("Não foi possível excluir a coleção agora"));
  });

  it("excluir coleção vazia: some do menu na hora e a página dá 404", async () => {
    const f = formWith(await text("/admin/colecoes"), `name="id" value="${id}"`, "Excluir");
    const r = await post("/admin/colecoes", f);
    assert.equal(r.status, 303);
    assert.match(r.headers.get("location")!, /aviso=excluido/);
    assert.equal(await db.collection.findUnique({ where: { id } }), null);
    assert.ok(!menuItems(await text("/", false)).some((m) => m.slug === slug), "ainda está no menu");
    assert.equal((await get(`/colecoes/${slug}`, false)).status, 404);
  });
});

describe("autores", () => {
  const name = `${P} Autora Ç`;
  let id: number;
  const body = (extra: Record<string, string> = {}) => ({ name, bio: "Biografia de teste.", photo: "", featured: "on", sortOrder: "-1", ...extra });

  it("cadastrar em destaque: aparece na página Autores imediatamente", async () => {
    await text("/autores", false); // esquenta o cache
    const f = formWith(await text("/admin/autores/novo"), /name="name"/);
    const r = await post("/admin/autores/novo", f, body());
    assert.equal(r.status, 303);
    assert.match(r.headers.get("location")!, /aviso=criado/);
    const row = await db.author.findFirstOrThrow({ where: { name } });
    id = row.id;
    assert.equal(row.featured, true);
    assert.equal(row.photo, null);
    assert.ok((await text("/autores", false)).includes(name), "página Autores não atualizou");
  });

  it("nome repetido (até só na caixa) é recusado com mensagem, sem criar", async () => {
    const f = formWith(await text("/admin/autores/novo"), /name="name"/);
    const before = await db.author.count();
    for (const n of [name, name.toUpperCase()]) {
      const r = await post("/admin/autores/novo", f, body({ name: n }));
      assert.equal(r.status, 200);
      assert.match(await r.text(), /já existe um autor com esse nome/);
    }
    assert.equal(await db.author.count(), before);
  });

  it("editar: troca nome/foto, tira do destaque e a página Autores atualiza na hora", async () => {
    const f = formWith(await text(`/admin/autores/${id}`), /name="name"/);
    const r = await post(`/admin/autores/${id}`, f, body({ name: `${name} Editada`, featured: "__omit__", photo: "/img/foto.jpg" }));
    assert.equal(r.status, 303);
    const row = await db.author.findUniqueOrThrow({ where: { id } });
    assert.equal(row.name, `${name} Editada`);
    assert.equal(row.featured, false);
    assert.equal(row.photo, "/img/foto.jpg");
    assert.ok(!(await text("/autores", false)).includes(`${name} Editada`), "ainda aparece em Autores");
  });

  it("erros: foto inválida e ordem inválida", async () => {
    const f = formWith(await text("/admin/autores/novo"), /name="name"/);
    assert.match(await (await post("/admin/autores/novo", f, body({ name: `${P} X`, photo: "javascript:alert(1)" }))).text(), /Foto: /);
    assert.match(await (await post("/admin/autores/novo", f, body({ name: `${P} X`, sortOrder: "abc" }))).text(), /Ordem: /);
    assert.equal(await db.author.findFirst({ where: { name: `${P} X` } }), null);
  });

  it("autor em livro: sem botão excluir; POST forçado é recusado e a mensagem explica", async () => {
    const col = await db.collection.create({ data: { slug: "zz-http-col-autor", title: `${P} Col Autor`, description: "d", inMenu: false } });
    const { createBook } = await import("../src/server/services/book-admin");
    const book = await createBook({
      title: `${P} Livro Autor`, description: "d", year: 2024, coverImage: "/img/x.jpg", soldOut: false, published: true,
      collectionId: col.id, authors: [{ authorId: id, role: "AUTHOR" }],
    });
    const list = await text("/admin/autores");
    assert.ok(list.includes("Em uso: não pode excluir"));

    const free = await db.author.create({ data: { name: `${P} Livre` } });
    const delFields = formWith(await text("/admin/autores"), `name="id" value="${free.id}"`, "Excluir");
    const r = await post("/admin/autores", delFields, { id: String(id) });
    assert.equal(r.status, 303);
    assert.equal(r.headers.get("location"), `/admin/autores?erro=em-uso&ref=${id}`);
    assert.ok(await db.author.findUnique({ where: { id } }));
    assert.ok((await text(`/admin/autores?erro=em-uso&ref=${id}`)).includes("está em 1 livro."));

    await db.book.delete({ where: { id: book.id } });
    await db.collection.delete({ where: { id: col.id } });
  });

  it("autor novo já aparece na lista de autores do formulário de livros", async () => {
    const html = await text("/admin/livros/novo");
    assert.ok(html.includes(`${name} Editada`));
  });

  it("excluir autor livre: apaga e avisa", async () => {
    const f = formWith(await text("/admin/autores"), `name="id" value="${id}"`, "Excluir");
    const r = await post("/admin/autores", f);
    assert.equal(r.status, 303);
    assert.match(r.headers.get("location")!, /aviso=excluido/);
    assert.equal(await db.author.findUnique({ where: { id } }), null);
  });
});

describe("notícias: cadastrar, editar, esconder, excluir (site atualiza na hora)", () => {
  const title = `${P} Notícia Ação`;
  const slug = "zz-http-noticia-acao";
  let id: number;
  const sections = JSON.stringify([
    { texto: "Primeiro parágrafo.", img: "", legenda: "" },
    { texto: "Segundo, com imagem.", img: "/img/sec.jpg", legenda: "Legenda da imagem" },
  ]);
  const body = (extra: Record<string, string> = {}) => ({
    title, subtitle: "Um subtítulo", authorName: "Fulano", publishedAt: "2099-01-01", thumbnail: "/img/mini.jpg",
    sectionsJson: sections, closingText: "Texto final.", externalUrl: "", published: "on", inMagazine: "on", ...extra,
  });

  it("cadastrar: cria com slug; home, revista e página mostram na hora", async () => {
    assert.ok(!(await text("/", false)).includes(slug));
    assert.ok(!(await text("/revista", false)).includes(slug));
    const f = formWith(await text("/admin/noticias/novo"), /name="title"/);
    const r = await post("/admin/noticias/novo", f, body());
    assert.equal(r.status, 303, (await r.text()).slice(0, 200));
    assert.match(r.headers.get("location")!, /aviso=criado/);

    const row = await db.article.findFirstOrThrow({ where: { title } });
    id = row.id;
    assert.equal(row.slug, slug);
    assert.equal(row.publishedAt.toISOString(), "2099-01-01T12:00:00.000Z");
    assert.equal((row.sections as unknown[]).length, 2);

    assert.ok((await text("/", false)).includes(`href="/noticias/${slug}"`), "home não atualizou");
    assert.ok((await text("/revista", false)).includes(`href="/noticias/${slug}"`), "revista não atualizou");
    const page = await text(`/noticias/${slug}`, false);
    assert.ok(page.includes("Primeiro parágrafo.") && page.includes("Segundo, com imagem.") && page.includes("Texto final."));
    // data 2099: é a mais recente, então vem em primeiro na home
    const home = await text("/", false);
    assert.ok(home.indexOf(`/noticias/${slug}`) < home.indexOf("/noticias/devir-teatro"));
  });

  it("erros: sem seções, data inválida, miniatura inválida, link inválido", async () => {
    const f = formWith(await text("/admin/noticias/novo"), /name="title"/);
    const before = await db.article.count();
    assert.match(await (await post("/admin/noticias/novo", f, body({ title: `${P} E1`, sectionsJson: "[]" }))).text(), /Seções: /);
    assert.match(await (await post("/admin/noticias/novo", f, body({ title: `${P} E2`, publishedAt: "2026-02-31" }))).text(), /Data: /);
    assert.match(await (await post("/admin/noticias/novo", f, body({ title: `${P} E3`, thumbnail: "javascript:x" }))).text(), /Miniatura: /);
    assert.match(await (await post("/admin/noticias/novo", f, body({ title: `${P} E4`, externalUrl: "xx" }))).text(), /Link externo: /);
    assert.equal(await db.article.count(), before);
  });

  it("o formulário de edição vem com as seções, a miniatura e a data preenchidas", async () => {
    const html = await text(`/admin/noticias/${id}`);
    assert.ok(html.includes("2099-01-01"));
    assert.ok(html.includes("/noticias/" + slug));
    const sectionsField = formWith(html, /name="title"/).find(([k]) => k === "sectionsJson");
    assert.ok(sectionsField, "campo sectionsJson ausente");
    const parsed = JSON.parse(sectionsField![1]) as { texto: string; img: string; legenda: string }[];
    assert.equal(parsed.length, 2);
    assert.equal(parsed[1].legenda, "Legenda da imagem");
  });

  it("editar: slug não muda, dados e seções mudam, e a página atualiza na hora", async () => {
    const f = formWith(await text(`/admin/noticias/${id}`), /name="title"/);
    const r = await post(
      `/admin/noticias/${id}`, f,
      body({ title: `${title} Editada`, inMagazine: "__omit__", sectionsJson: JSON.stringify([{ texto: "Só um parágrafo novo.", img: "", legenda: "" }]) }),
    );
    assert.equal(r.status, 303);
    assert.match(r.headers.get("location")!, /aviso=salvo/);
    const row = await db.article.findUniqueOrThrow({ where: { id } });
    assert.equal(row.slug, slug);
    assert.equal(row.inMagazine, false);
    const page = await text(`/noticias/${slug}`, false);
    assert.ok(page.includes("Só um parágrafo novo.") && !page.includes("Primeiro parágrafo."));
    assert.ok(!(await text("/revista", false)).includes(`/noticias/${slug}`), "saiu da revista, mas ainda aparece");
  });

  it("esconder some do site na hora; mostrar volta", async () => {
    const hide = formWith(await text("/admin/noticias"), `name="id" value="${id}"`, "Esconder");
    assert.equal((await post("/admin/noticias", hide)).status, 303);
    assert.equal((await db.article.findUniqueOrThrow({ where: { id } })).published, false);
    assert.equal((await get(`/noticias/${slug}`, false)).status, 404);
    assert.ok(!(await text("/", false)).includes(`/noticias/${slug}`));
    assert.ok((await text("/admin/noticias")).includes("Escondida"));

    const show = formWith(await text("/admin/noticias"), `name="id" value="${id}"`, "Mostrar");
    assert.equal((await post("/admin/noticias", show)).status, 303);
    assert.equal((await get(`/noticias/${slug}`, false)).status, 200);
    assert.ok((await text("/", false)).includes(`/noticias/${slug}`));
  });

  it("excluir: apaga e o site atualiza na hora", async () => {
    const f = formWith(await text("/admin/noticias"), `name="id" value="${id}"`, "Excluir");
    const r = await post("/admin/noticias", f);
    assert.equal(r.status, 303);
    assert.match(r.headers.get("location")!, /aviso=excluido/);
    assert.equal(await db.article.findUnique({ where: { id } }), null);
    assert.equal((await get(`/noticias/${slug}`, false)).status, 404);
    assert.ok(!(await text("/", false)).includes(slug));
  });

  it("nada sensível nos logs do servidor", () => {
    assert.ok(!/senha-de-teste|passwordHash/i.test(output));
  });
});
