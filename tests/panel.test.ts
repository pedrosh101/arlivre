import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.DATABASE_URL ||= "postgresql://arlivre:arlivre@localhost:5432/arlivre_test";
process.env.NEXTAUTH_SECRET ||= "0123456789012345678901234567890123456789";
process.env.CLOUDINARY_URL = "cloudinary://123456789012345:s3cr3t-abcDEF@testcloud"; // antes de o env.ts ser lido

import { parseArticleForm, parseDateInput } from "../src/lib/article-form";
import { parseAuthorForm } from "../src/lib/author-form";
import { parseCollectionForm } from "../src/lib/collection-form";
import { slugify, uniqueSlug } from "../src/lib/slug";

let db: typeof import("../src/server/db").db;
let authorAdmin: typeof import("../src/server/services/author-admin");
let collAdmin: typeof import("../src/server/services/collection-admin");
let artAdmin: typeof import("../src/server/services/article-admin");
let bookAdmin: typeof import("../src/server/services/book-admin");
let collections: typeof import("../src/server/services/collections");
let articles: typeof import("../src/server/services/articles");
let AdminError: typeof import("../src/server/services/admin-error").AdminError;

const P = "Zz Painel";

async function cleanup() {
  await db.book.deleteMany({ where: { collection: { title: { startsWith: P } } } });
  await db.collection.deleteMany({ where: { title: { startsWith: P } } });
  await db.author.deleteMany({ where: { name: { startsWith: P } } });
  await db.article.deleteMany({ where: { title: { startsWith: P } } });
}

before(async () => {
  db = (await import("../src/server/db")).db;
  authorAdmin = await import("../src/server/services/author-admin");
  collAdmin = await import("../src/server/services/collection-admin");
  artAdmin = await import("../src/server/services/article-admin");
  bookAdmin = await import("../src/server/services/book-admin");
  collections = await import("../src/server/services/collections");
  articles = await import("../src/server/services/articles");
  AdminError = (await import("../src/server/services/admin-error")).AdminError;
  await cleanup();
});
after(async () => {
  await cleanup();
  await db.$disconnect();
});

describe("slugify: prefixo 'noticia' e corte por palavra inteira", () => {
  it("fallback e prefixo de número puro usam a palavra pedida", () => {
    assert.equal(slugify("???", "noticia"), "noticia");
    assert.equal(slugify("2026", "noticia"), "noticia-2026");
    assert.equal(slugify("???"), "livro");
  });

  it("título longo é cortado na última palavra inteira, até 80 caracteres", () => {
    const s = slugify("Lançamento de livro com ensaios de integrantes dos Laboratórios de Criação – Escrita de Literatura e Teoria (USP)", "noticia");
    assert.equal(s, "lancamento-de-livro-com-ensaios-de-integrantes-dos-laboratorios-de-criacao");
    assert.ok(s.length <= 80 && !s.endsWith("-"));
  });

  it("palavra única enorme é cortada em 80, sem hífen no fim", () => {
    const s = slugify("a".repeat(200));
    assert.equal(s.length, 80);
  });

  it("não corta se a 81ª letra já é fim de palavra", () => {
    const t = `${"a".repeat(40)} ${"b".repeat(39)} depois`; // 40 + 1 + 39 = 80, próximo é espaço
    assert.equal(slugify(t), `${"a".repeat(40)}-${"b".repeat(39)}`);
  });
});

describe("SQL (migration) e TypeScript geram o mesmo endereço", () => {
  const titles = [
    "Lançamento de livro com ensaios de integrantes dos Laboratórios de Criação – Escrita de Literatura e Teoria (USP)",
    "DEVIR-TEATRO",
    "Uma palavra muito longa em português para testar o corte do endereço no meio de uma palavra grande demais",
    "abcdefghij".repeat(12),
    "curto",
    `${"a".repeat(40)} ${"b".repeat(39)} depois`,
    "aaaaaaaaaaaaaaaaaaaaaaaaa bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb",
    "palavra ".repeat(20),
    "Ação & Reação: Ñandú, çedilha!",
    "2026",
    "???",
    "  ---  ",
    "Mais de oitenta caracteres com várias palavras curtas aqui e ali só para cortar certinho ok",
  ];
  it("títulos reais e sintéticos", async () => {
    const rows = await db.$queryRawUnsafe<{ title: string; s: string }[]>(
      `WITH input AS (SELECT t AS title FROM unnest($1::text[]) AS x(t)),
       t AS (
         SELECT title, btrim(regexp_replace(lower(translate(title,
           'áàâãäåÁÀÂÃÄÅéèêëÉÈÊËíìîïÍÌÎÏóòôõöÓÒÔÕÖúùûüÚÙÛÜçÇñÑ',
           'aaaaaaAAAAAAeeeeEEEEiiiiIIIIoooooOOOOOuuuuUUUUcCnN')), '[^a-z0-9]+', '-', 'g'), '-') AS t FROM input),
       cleaned AS (
         SELECT title, btrim(CASE WHEN length(t) > 80 AND substr(t, 81, 1) <> '-'
              AND 80 - position('-' in reverse(left(t, 80))) >= 20
           THEN left(left(t, 80), 80 - position('-' in reverse(left(t, 80)))) ELSE left(t, 80) END, '-') AS s FROM t)
       SELECT title, CASE WHEN s = '' THEN 'noticia' WHEN s ~ '^[0-9]+$' THEN 'noticia-' || s ELSE s END AS s FROM cleaned`,
      titles,
    );
    assert.equal(rows.length, titles.length);
    for (const r of rows) assert.equal(slugify(r.title, "noticia"), r.s, JSON.stringify(r.title));
  });

  it("as notícias que já existiam têm o slug que a regra gera, e a tabela de redirecionamentos bate", async () => {
    const rows = await db.article.findMany({ where: { id: { in: [1, 2] } }, orderBy: { id: "asc" } });
    assert.equal(rows.length, 2);
    const taken = new Set<string>();
    const legacy = (await import("../src/lib/legacy-article-redirects.json", { with: { type: "json" } })).default as Record<string, string>;
    for (const r of rows) {
      const exp = uniqueSlug(slugify(r.title, "noticia"), taken);
      taken.add(exp);
      assert.equal(r.slug, exp);
      assert.equal(legacy[String(r.id)], r.slug);
    }
  });
});

const fd = (o: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(o)) if (v !== "__omit__") f.set(k, v);
  return f;
};

describe("parseAuthorForm", () => {
  const ok = { name: "Fulana", bio: "Bio", photo: "", featured: "on", sortOrder: "2" };
  it("aceita e converte", () => {
    const r = parseAuthorForm(fd(ok));
    assert.ok(r.ok && r.data.name === "Fulana" && r.data.featured && r.data.sortOrder === 2 && r.data.photo === undefined);
  });
  it("ordem vazia vira 100; sem destaque vira false", () => {
    const r = parseAuthorForm(fd({ ...ok, sortOrder: "", featured: "__omit__" }));
    assert.ok(r.ok && r.data.sortOrder === 100 && r.data.featured === false);
  });
  for (const [name, o, re] of [
    ["nome vazio", { name: "  " }, /Nome/],
    ["ordem não numérica", { sortOrder: "abc" }, /Ordem/],
    ["ordem decimal", { sortOrder: "1.5" }, /Ordem/],
    ["foto com javascript:", { photo: "javascript:alert(1)" }, /Foto/],
    ["foto protocol-relative", { photo: "//evil.example/x.jpg" }, /Foto/],
    ["bio gigante", { bio: "x".repeat(5001) }, /Biografia/],
  ] as [string, Record<string, string>, RegExp][]) {
    it(`recusa ${name}`, () => {
      const r = parseAuthorForm(fd({ ...ok, ...o }));
      assert.ok(!r.ok);
      if (!r.ok) assert.match(r.error, re);
    });
  }
});

describe("parseCollectionForm", () => {
  const ok = { title: "Nova", description: "Texto", sortOrder: "5", menuLabel: "Nova (Ensaios)", inMenu: "on" };
  it("aceita", () => {
    const r = parseCollectionForm(fd(ok));
    assert.ok(r.ok && r.data.inMenu && r.data.menuLabel === "Nova (Ensaios)" && r.data.sortOrder === 5);
  });
  it("sem 'inMenu' marcado fica fora do menu; texto do menu vazio vira undefined", () => {
    const r = parseCollectionForm(fd({ ...ok, inMenu: "__omit__", menuLabel: "" }));
    assert.ok(r.ok && r.data.inMenu === false && r.data.menuLabel === undefined);
  });
  for (const [name, o, re] of [
    ["título vazio", { title: "" }, /Título/],
    ["descrição vazia", { description: "  " }, /Descrição/],
    ["ordem inválida", { sortOrder: "x" }, /Ordem/],
  ] as [string, Record<string, string>, RegExp][]) {
    it(`recusa ${name}`, () => {
      const r = parseCollectionForm(fd({ ...ok, ...o }));
      assert.ok(!r.ok);
      if (!r.ok) assert.match(r.error, re);
    });
  }
});

describe("parseArticleForm", () => {
  const sections = (s: unknown[]) => JSON.stringify(s);
  const ok = {
    title: "Notícia",
    subtitle: "",
    authorName: "",
    publishedAt: "2026-03-15",
    thumbnail: "/img/mini.jpg",
    sectionsJson: sections([{ texto: "Primeiro parágrafo", img: "", legenda: "" }]),
    closingText: "",
    externalUrl: "",
    published: "on",
  };
  it("aceita e usa meio-dia UTC (o dia não vira por fuso)", () => {
    const r = parseArticleForm(fd(ok));
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.data.publishedAt.toISOString(), "2026-03-15T12:00:00.000Z");
      assert.equal(r.data.published, true);
      assert.equal(r.data.inMagazine, false);
      assert.equal(r.data.sections.length, 1);
    }
  });
  it("descarta seções totalmente em branco, mantém as com imagem só", () => {
    const r = parseArticleForm(
      fd({ ...ok, sectionsJson: sections([{ texto: "", img: "", legenda: "" }, { texto: "", img: "/img/a.jpg", legenda: "" }, { texto: "x", img: "", legenda: "" }]) }),
    );
    assert.ok(r.ok && r.data.sections.length === 2);
  });
  it("datas: válidas e inválidas", () => {
    assert.ok(parseDateInput("2024-02-29"));
    assert.equal(parseDateInput("2023-02-29"), null);
    assert.equal(parseDateInput("2026-13-01"), null);
    assert.equal(parseDateInput("15/03/2026"), null);
    assert.equal(parseDateInput(""), null);
  });
  for (const [name, o, re] of [
    ["sem seções", { sectionsJson: sections([]) }, /Seções/],
    ["só seções em branco", { sectionsJson: sections([{ texto: " ", img: "", legenda: "" }]) }, /Seções/],
    ["JSON quebrado", { sectionsJson: "{nao" }, /Seções/],
    ["JSON que não é lista", { sectionsJson: '{"a":1}' }, /Seções/],
    ["título vazio", { title: "" }, /Título/],
    ["miniatura vazia", { thumbnail: "" }, /Miniatura/],
    ["miniatura javascript:", { thumbnail: "javascript:alert(1)" }, /Miniatura/],
    ["imagem de seção inválida", { sectionsJson: sections([{ texto: "a", img: "ftp://x", legenda: "" }]) }, /Seção 1/],
    ["link externo inválido", { externalUrl: "não é url" }, /Link externo/],
    ["data inválida", { publishedAt: "2026-02-31" }, /Data/],
  ] as [string, Record<string, string>, RegExp][]) {
    it(`recusa ${name}`, () => {
      const r = parseArticleForm(fd({ ...ok, ...o }));
      assert.ok(!r.ok, "deveria recusar");
      if (!r.ok) assert.match(r.error, re);
    });
  }
});

describe("autores (serviço)", () => {
  const input = (name: string, extra = {}) => {
    const r = parseAuthorForm(fd({ name, bio: "", photo: "", featured: "__omit__", sortOrder: "", ...extra }));
    assert.ok(r.ok);
    return (r as { ok: true; data: Parameters<typeof authorAdmin.createAuthor>[0] }).data;
  };

  it("cria, edita e lista com a contagem de livros; destaque vem antes", async () => {
    const a = await authorAdmin.createAuthor(input(`${P} Autora A`));
    const b = await authorAdmin.createAuthor(input(`${P} Autora B`, { featured: "on", sortOrder: "-5" }));
    await authorAdmin.updateAuthor(a.id, input(`${P} Autora A2`, { bio: "nova bio" }));
    const list = (await authorAdmin.listAuthorsForAdmin()).filter((x) => x.name.startsWith(P));
    assert.deepEqual(list.map((x) => x.name), [`${P} Autora B`, `${P} Autora A2`]);
    assert.equal(list[1].bio, "nova bio");
    assert.equal(list[0]._count.books, 0);
    assert.equal((await authorAdmin.getAuthorForAdmin(b.id))?.featured, true);
  });

  it("recusa nome repetido, inclusive só na caixa", async () => {
    await authorAdmin.createAuthor(input(`${P} Única`));
    await assert.rejects(authorAdmin.createAuthor(input(`${P} Única`)), AdminError);
    await assert.rejects(authorAdmin.createAuthor(input(`${P.toLowerCase()} única`)), AdminError);
    const x = await authorAdmin.createAuthor(input(`${P} Outra`));
    await assert.rejects(authorAdmin.updateAuthor(x.id, input(`${P} Única`)), AdminError);
    await authorAdmin.updateAuthor(x.id, input(`${P} Outra`)); // manter o próprio nome é permitido
  });

  it("editar inexistente dá erro claro", async () => {
    await assert.rejects(authorAdmin.updateAuthor(99999999, input(`${P} Fantasma`)), AdminError);
  });

  it("não exclui autor que está em livro; exclui o livre; excluir de novo não dá erro", async () => {
    const col = await collAdmin.createCollection({ title: `${P} Col Autor`, description: "d", sortOrder: 0, inMenu: false });
    const au = await authorAdmin.createAuthor(input(`${P} Em livro`));
    const book = await bookAdmin.createBook({
      title: `${P} Livro`, description: "d", year: 2024, coverImage: "/img/x.jpg", soldOut: false, published: true,
      collectionId: col.id, authors: [{ authorId: au.id, role: "AUTHOR" }],
    });
    await assert.rejects(authorAdmin.deleteAuthor(au.id), (e) => e instanceof AdminError && /está em 1 livro\./.test(e.message));
    assert.ok(await authorAdmin.getAuthorForAdmin(au.id), "continua existindo");
    await bookAdmin.deleteBook(book.id);
    await authorAdmin.deleteAuthor(au.id);
    assert.equal(await authorAdmin.getAuthorForAdmin(au.id), null);
    await authorAdmin.deleteAuthor(au.id);
  });
});

describe("coleções (serviço) e menu do site", () => {
  const input = (title: string, extra: Record<string, unknown> = {}) => ({
    title, description: "Descrição", sortOrder: 50, inMenu: true, ...extra,
  });

  it("cria com slug do título; repetido ganha -2; editar mantém o slug", async () => {
    const a = await collAdmin.createCollection(input(`${P} Série Ação`));
    const b = await collAdmin.createCollection(input(`${P} Série Ação`));
    assert.equal(a.slug, "zz-painel-serie-acao");
    assert.equal(b.slug, "zz-painel-serie-acao-2");
    const upd = await collAdmin.updateCollection(a.id, input(`${P} Título Novo`, { menuLabel: "Texto do menu" }));
    assert.equal(upd.slug, a.slug);
    assert.equal((await collAdmin.getCollectionForAdmin(a.id))?.menuLabel, "Texto do menu");
  });

  it("dois cadastros simultâneos com o mesmo título não colidem", async () => {
    const r = await Promise.all([1, 2, 3, 4].map(() => collAdmin.createCollection(input(`${P} Corrida`))));
    assert.equal(new Set(r.map((x) => x.slug)).size, 4);
  });

  it("próxima ordem vem depois da maior", async () => {
    const max = (await db.collection.aggregate({ _max: { sortOrder: true } }))._max.sortOrder ?? 0;
    assert.equal(await collAdmin.nextCollectionOrder(), max + 1);
  });

  it("menu: só inMenu, na ordem do painel, com rótulo ou título; o Vírus fica de fora", async () => {
    const menu = await collections.listMenuCollections();
    const slugs = menu.map((m) => m.slug);
    assert.deepEqual(slugs.slice(0, 4), ["narrar-cartografar", "mutacoes-em-tempo-presente", "ambulante", "poesia-vida-linguagem"]);
    assert.ok(!slugs.includes("virus"));
    assert.equal(menu[0].label, "Narrar, Cartografar (Narrativas)");

    const c = await collAdmin.createCollection(input(`${P} No Menu`, { sortOrder: 9999 }));
    const noLabel = (await collections.listMenuCollections()).find((m) => m.slug === c.slug);
    assert.equal(noLabel?.label, `${P} No Menu`, "sem texto no menu usa o título");
    await collAdmin.updateCollection(c.id, input(`${P} No Menu`, { sortOrder: 9999, menuLabel: "Rótulo (Teste)" }));
    assert.equal((await collections.listMenuCollections()).find((m) => m.slug === c.slug)?.label, "Rótulo (Teste)");
    await collAdmin.updateCollection(c.id, input(`${P} No Menu`, { sortOrder: 9999, inMenu: false }));
    assert.ok(!(await collections.listMenuCollections()).some((m) => m.slug === c.slug));
  });

  it("não exclui coleção com livros; exclui a vazia", async () => {
    const col = await collAdmin.createCollection(input(`${P} Com Livro`));
    const au = await db.author.findFirstOrThrow();
    const book = await bookAdmin.createBook({
      title: `${P} Livro Col`, description: "d", year: 2024, coverImage: "/img/x.jpg", soldOut: false, published: true,
      collectionId: col.id, authors: [{ authorId: au.id, role: "AUTHOR" }],
    });
    await assert.rejects(collAdmin.deleteCollection(col.id), (e) => e instanceof AdminError && /tem 1 livro\. Mude-o/.test(e.message));
    await bookAdmin.deleteBook(book.id);
    await collAdmin.deleteCollection(col.id);
    assert.equal(await collAdmin.getCollectionForAdmin(col.id), null);
    await collAdmin.deleteCollection(col.id);
  });

  it("editar inexistente dá erro claro", async () => {
    await assert.rejects(collAdmin.updateCollection(99999999, input(`${P} X`)), AdminError);
  });
});

describe("notícias (serviço)", () => {
  const data = (title: string, extra: Record<string, unknown> = {}) => {
    const r = parseArticleForm(
      fd({
        title, subtitle: "", authorName: "", publishedAt: "2026-05-01", thumbnail: "/img/m.jpg",
        sectionsJson: JSON.stringify([{ texto: "Texto", img: "", legenda: "" }]), closingText: "", externalUrl: "",
        published: "on", ...(extra as Record<string, string>),
      }),
    );
    assert.ok(r.ok);
    return (r as { ok: true; data: Parameters<typeof artAdmin.createArticle>[0] }).data;
  };

  it("cria com slug 'noticia', repetido ganha -2; editar mantém o slug e troca os dados", async () => {
    const a = await artAdmin.createArticle(data(`${P} Notícia Ñ`));
    const b = await artAdmin.createArticle(data(`${P} Notícia Ñ`));
    assert.deepEqual([a.slug, b.slug], ["zz-painel-noticia-n", "zz-painel-noticia-n-2"]);
    const upd = await artAdmin.updateArticle(a.id, data(`${P} Outro título`, { subtitle: "Sub", inMagazine: "on" }));
    assert.equal(upd.slug, a.slug);
    const row = await artAdmin.getArticleForAdmin(a.id);
    assert.equal(row?.subtitle, "Sub");
    assert.equal(row?.inMagazine, true);
    assert.equal(row?.publishedAt.toISOString().slice(0, 10), "2026-05-01");
  });

  it("dois cadastros simultâneos não colidem", async () => {
    const r = await Promise.all([1, 2, 3].map(() => artAdmin.createArticle(data(`${P} Corrida`))));
    assert.equal(new Set(r.map((x) => x.slug)).size, 3);
  });

  it("publicar/esconder reflete no site público; revista só com inMagazine", async () => {
    const a = await artAdmin.createArticle(data(`${P} Visível`, { inMagazine: "on" }));
    assert.equal((await articles.getPublishedArticle(a.slug))?.slug, a.slug);
    assert.ok((await articles.listPublishedArticleSlugs()).includes(a.slug));
    assert.ok((await articles.listPublishedArticles({ magazineOnly: true })).some((n) => n.slug === a.slug));

    await artAdmin.setArticlePublished(a.id, false);
    assert.equal(await articles.getPublishedArticle(a.slug), null);
    assert.ok(!(await articles.listPublishedArticleSlugs()).includes(a.slug));
    assert.ok((await artAdmin.listArticlesForAdmin()).some((x) => x.id === a.id), "o painel lista escondidas");
    await artAdmin.setArticlePublished(a.id, true);
    assert.equal((await articles.getPublishedArticle(a.slug))?.slug, a.slug);
  });

  it("ordena pela data, a mais recente primeiro", async () => {
    const old = await artAdmin.createArticle(data(`${P} Antiga`, { publishedAt: "2001-01-01" }));
    const recent = await artAdmin.createArticle(data(`${P} Recente`, { publishedAt: "2099-01-01" }));
    const list = (await artAdmin.listArticlesForAdmin()).map((x) => x.id);
    assert.ok(list.indexOf(recent.id) < list.indexOf(old.id));
    assert.equal((await articles.listPublishedArticles())[0].id, recent.id);
  });

  it("as imagens das seções contam como 'em uso' (não dá para apagar na biblioteca)", async () => {
    const a = await artAdmin.createArticle(
      data(`${P} Com imagem`, {
        thumbnail: "https://res.cloudinary.com/testcloud/image/upload/v1/arlivre/mini-x.webp",
        sectionsJson: JSON.stringify([{ texto: "t", img: "https://res.cloudinary.com/testcloud/image/upload/v1/arlivre/secao-x.webp", legenda: "" }]),
      }),
    );
    const { getUsedImagePublicIds } = await import("../src/server/services/image-usage");
    const used = await getUsedImagePublicIds();
    assert.ok(used.has("arlivre/mini-x") && used.has("arlivre/secao-x"));
    await artAdmin.deleteArticle(a.id);
    assert.ok(!(await getUsedImagePublicIds()).has("arlivre/secao-x"));
  });

  it("excluir apaga; editar/alternar inexistente dá erro claro; excluir de novo não dá erro", async () => {
    const a = await artAdmin.createArticle(data(`${P} Apagar`));
    await artAdmin.deleteArticle(a.id);
    assert.equal(await artAdmin.getArticleForAdmin(a.id), null);
    await artAdmin.deleteArticle(a.id);
    await assert.rejects(artAdmin.updateArticle(a.id, data(`${P} X`)), AdminError);
    await assert.rejects(artAdmin.setArticlePublished(a.id, false), AdminError);
  });
});
