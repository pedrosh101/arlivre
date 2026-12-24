import assert from "node:assert/strict";
import { after, before, describe, it } from "node:test";

process.env.DATABASE_URL ||= "postgresql://arlivre:arlivre@localhost:5432/arlivre_test";
process.env.NEXTAUTH_SECRET ||= "0123456789012345678901234567890123456789";

import { parseBookForm } from "../src/lib/book-form";
import { slugify, uniqueSlug } from "../src/lib/slug";

let db: typeof import("../src/server/db").db;
let admin: typeof import("../src/server/services/book-admin");
let pub: typeof import("../src/server/services/books");

const PREFIX = "Zz Teste Livro";
let collectionId: number;
let authorIds: number[];

before(async () => {
  db = (await import("../src/server/db")).db;
  admin = await import("../src/server/services/book-admin");
  pub = await import("../src/server/services/books");
  collectionId = (await db.collection.findFirstOrThrow()).id;
  authorIds = (await db.author.findMany({ take: 3, orderBy: { id: "asc" } })).map((a) => a.id);
  await cleanup();
});
async function cleanup() {
  await db.book.deleteMany({ where: { title: { startsWith: PREFIX } } });
}
after(async () => {
  await cleanup();
  await db.$disconnect();
});

describe("slugify / uniqueSlug", () => {
  const cases: [string, string][] = [
    ["Bebete Bezos", "bebete-bezos"],
    ["A Lágrima Macrológica: Hospital Brasil", "a-lagrima-macrologica-hospital-brasil"],
    ["  Ação & Reação!!  ", "acao-reacao"],
    ["Ñandú, çedilha e ÃÕ", "nandu-cedilha-e-ao"],
    ["O Asaro", "o-asaro"],
    ["???", "livro"],
    ["", "livro"],
    ["2020", "livro-2020"], // nunca só números: não pode ser confundido com um ID antigo
    ["100", "livro-100"],
    ["Livro 2020", "livro-2020"],
    ["<script>alert(1)</script>", "script-alert-1-script"],
    ["../../etc/passwd", "etc-passwd"],
  ];
  for (const [input, expected] of cases) {
    it(`${JSON.stringify(input)} => ${expected}`, () => assert.equal(slugify(input), expected));
  }

  it("limita o tamanho e não termina em hífen", () => {
    const s = slugify("palavra ".repeat(40));
    assert.ok(s.length <= 80);
    assert.ok(!s.endsWith("-") && !s.startsWith("-"));
  });

  it("todo slug gerado respeita o formato permitido", () => {
    for (const t of ["x", "A  B", "çç", "1", "- - -", "💥 emoji"]) {
      assert.match(slugify(t), /^[a-z0-9]+(?:-[a-z0-9]+)*$/);
    }
  });

  it("uniqueSlug acrescenta -2, -3...", () => {
    assert.equal(uniqueSlug("a", new Set()), "a");
    assert.equal(uniqueSlug("a", new Set(["a"])), "a-2");
    assert.equal(uniqueSlug("a", new Set(["a", "a-2"])), "a-3");
  });

  it("os slugs dos livros já no banco são os que a regra gera (migration = código)", async () => {
    const rows = await db.book.findMany({ where: { id: { gte: 100, lte: 121 } }, orderBy: { id: "asc" } });
    assert.equal(rows.length, 22);
    const taken = new Set<string>();
    for (const r of rows) {
      const expected = uniqueSlug(slugify(r.title), taken);
      taken.add(expected);
      assert.equal(r.slug, expected, `livro ${r.id}`);
    }
  });
});

function form(over: Record<string, string> = {}, authors?: unknown) {
  const fd = new FormData();
  const base: Record<string, string> = {
    title: `${PREFIX} Um`,
    description: "Descrição do livro.",
    year: "2024",
    pages: "120",
    price: "60,00",
    coverImage: "/img/capa.jpg",
    buyUrl: "",
    whatsappUrl: "",
    collectionId: String(collectionId),
    published: "on",
    authorsJson: JSON.stringify(authors ?? [{ authorId: authorIds[0], role: "AUTHOR" }]),
    ...over,
  };
  for (const [k, v] of Object.entries(base)) if (v !== "__omit__") fd.set(k, v);
  return fd;
}

describe("parseBookForm", () => {
  it("aceita um cadastro completo e converte o preço para centavos", () => {
    const r = parseBookForm(form({ price: "R$ 1.234,50", soldOut: "on" }));
    assert.ok(r.ok);
    if (r.ok) {
      assert.equal(r.data.priceCents, 123450);
      assert.equal(r.data.soldOut, true);
      assert.equal(r.data.published, true);
      assert.equal(r.data.authors.length, 1);
    }
  });
  it("preço, páginas e links são opcionais", () => {
    const r = parseBookForm(form({ price: "", pages: "" }));
    assert.ok(r.ok);
    if (r.ok) assert.equal(r.data.priceCents, undefined);
  });
  it("sem 'published' marcado, o livro fica escondido", () => {
    const r = parseBookForm(form({ published: "__omit__" }));
    assert.ok(r.ok && r.data.published === false);
  });

  const bad = (name: string, mk: () => FormData, match: RegExp) =>
    it(name, () => {
      const r = parseBookForm(mk());
      assert.ok(!r.ok, "deveria recusar");
      if (!r.ok) assert.match(r.error, match);
    });
  bad("recusa título vazio", () => form({ title: "   " }), /Título/);
  bad("recusa preço inválido", () => form({ price: "abc" }), /Preço/);
  bad("recusa preço zero ou negativo", () => form({ price: "-5" }), /Preço/);
  bad("recusa ano absurdo", () => form({ year: "1200" }), /Ano/);
  bad("recusa capa vazia", () => form({ coverImage: "" }), /Capa/);
  bad("recusa capa com javascript:", () => form({ coverImage: "javascript:alert(1)" }), /Capa/);
  bad("recusa link de compra inválido", () => form({ buyUrl: "não é url" }), /Link de compra/);
  bad("recusa sem coleção", () => form({ collectionId: "" }), /Coleção/);
  bad("recusa sem autor", () => form({}, []), /Autores/);
  bad("recusa autor repetido", () => form({}, [{ authorId: 1, role: "AUTHOR" }, { authorId: 1, role: "ORGANIZER" }]), /mesmo autor/);
  bad("recusa JSON de autores quebrado", () => form({ authorsJson: "{nao" }), /Autores/);
  bad("recusa papel inventado", () => form({}, [{ authorId: 1, role: "DONO" }]), /./);
});

describe("serviço de livros (banco de teste)", () => {
  const input = (
    title: string,
    authors: { authorId: number; role: "AUTHOR" | "ORGANIZER" }[] = [{ authorId: authorIds[0], role: "AUTHOR" }],
  ) => {
    const r = parseBookForm(form({ title }, authors));
    assert.ok(r.ok);
    return (r as { ok: true; data: Parameters<typeof admin.createBook>[0] }).data;
  };

  it("cria com slug do título e vincula autores na ordem e com o papel escolhido", async () => {
    const b = await admin.createBook(
      input(`${PREFIX} Autores`, [
        { authorId: authorIds[1], role: "ORGANIZER" },
        { authorId: authorIds[0], role: "AUTHOR" },
      ]),
    );
    assert.equal(b.slug, "zz-teste-livro-autores");
    const row = await admin.getBookForAdmin(b.id);
    assert.deepEqual(row!.authors.map((a) => [a.authorId, a.role, a.position]), [
      [authorIds[1], "ORGANIZER", 0],
      [authorIds[0], "AUTHOR", 1],
    ]);
    assert.equal(row!.priceCents, 6000);
    assert.equal(row!.published, true);
  });

  it("título repetido ganha -2, -3 (e ID novo continua a sequência)", async () => {
    const a = await admin.createBook(input(`${PREFIX} Igual`));
    const b = await admin.createBook(input(`${PREFIX} Igual`));
    const c = await admin.createBook(input(`${PREFIX} igual!`));
    assert.deepEqual([a.slug, b.slug, c.slug], ["zz-teste-livro-igual", "zz-teste-livro-igual-2", "zz-teste-livro-igual-3"]);
    assert.ok(a.id > 121 && b.id > a.id && c.id > b.id);
  });

  it("dois cadastros simultâneos com o mesmo título não colidem", async () => {
    const results = await Promise.all(
      [1, 2, 3, 4].map(() => admin.createBook(input(`${PREFIX} Corrida`))),
    );
    assert.equal(new Set(results.map((r) => r.slug)).size, 4);
  });

  it("recusa coleção ou autor inexistente com mensagem clara (e não cria nada)", async () => {
    const before = await db.book.count();
    await assert.rejects(admin.createBook({ ...input(`${PREFIX} X`), collectionId: 999999 }), admin.BookAdminError);
    await assert.rejects(
      admin.createBook(input(`${PREFIX} Y`, [{ authorId: 999999, role: "AUTHOR" }])),
      admin.BookAdminError,
    );
    assert.equal(await db.book.count(), before);
  });

  it("editar mantém o slug, troca os dados e refaz os autores", async () => {
    const b = await admin.createBook(input(`${PREFIX} Editar`));
    const upd = await admin.updateBook(
      b.id,
      input(`${PREFIX} Editar Título Novo`, [{ authorId: authorIds[2], role: "ORGANIZER" }]),
    );
    assert.equal(upd.slug, b.slug, "o endereço não pode mudar");
    const row = await admin.getBookForAdmin(b.id);
    assert.equal(row!.title, `${PREFIX} Editar Título Novo`);
    assert.deepEqual(row!.authors.map((a) => [a.authorId, a.role]), [[authorIds[2], "ORGANIZER"]]);
  });

  it("editar um livro inexistente dá erro claro", async () => {
    await assert.rejects(admin.updateBook(99999999, input(`${PREFIX} Fantasma`)), admin.BookAdminError);
  });

  it("esconder tira do site público; mostrar devolve", async () => {
    const b = await admin.createBook(input(`${PREFIX} Visível`));
    assert.equal((await pub.getPublishedBook(b.slug))?.slug, b.slug);
    assert.ok((await pub.listPublishedBookSlugs()).includes(b.slug));

    await admin.setBookPublished(b.id, false);
    assert.equal(await pub.getPublishedBook(b.slug), null);
    assert.ok(!(await pub.listPublishedBookSlugs()).includes(b.slug));
    assert.ok((await admin.listBooksForAdmin()).some((x) => x.id === b.id), "o painel ainda lista escondidos");

    await admin.setBookPublished(b.id, true);
    assert.equal((await pub.getPublishedBook(b.slug))?.slug, b.slug);
  });

  it("esgotado muda o título exibido no site", async () => {
    const b = await admin.createBook(input(`${PREFIX} Esgota`));
    await admin.setBookSoldOut(b.id, true);
    assert.equal((await pub.getPublishedBook(b.slug))?.title, `${PREFIX} Esgota (ESGOTADO)`);
    await admin.setBookSoldOut(b.id, false);
    assert.equal((await pub.getPublishedBook(b.slug))?.title, `${PREFIX} Esgota`);
  });

  it("alternar livro inexistente dá erro claro", async () => {
    await assert.rejects(admin.setBookPublished(99999999, false), admin.BookAdminError);
    await assert.rejects(admin.setBookSoldOut(99999999, true), admin.BookAdminError);
  });

  it("excluir apaga o livro e os vínculos, mas não os autores; excluir de novo não dá erro", async () => {
    const b = await admin.createBook(input(`${PREFIX} Apagar`, [{ authorId: authorIds[0], role: "AUTHOR" }]));
    const authorsBefore = await db.author.count();
    await admin.deleteBook(b.id);
    assert.equal(await admin.getBookForAdmin(b.id), null);
    assert.equal(await db.bookAuthor.count({ where: { bookId: b.id } }), 0);
    assert.equal(await db.author.count(), authorsBefore);
    await admin.deleteBook(b.id);
  });

  it("os livros antigos continuam acessíveis pelo slug", async () => {
    assert.equal((await pub.getPublishedBook("bebete-bezos"))?.id, 100);
    assert.equal(await pub.getPublishedBook("nao-existe"), null);
    assert.equal(await pub.getPublishedBook("100"), null, "ID numérico não é endereço de livro");
  });

  it("a tabela de redirecionamentos das URLs antigas bate com o banco e com a regra de slug", async () => {
    const legacy = (await import("../src/lib/legacy-book-redirects.json", { with: { type: "json" } })).default as Record<string, string>;
    const rows = await db.book.findMany({ where: { id: { gte: 100, lte: 121 } }, orderBy: { id: "asc" } });
    assert.equal(Object.keys(legacy).length, 22);
    for (const r of rows) assert.equal(legacy[String(r.id)], r.slug, `livro ${r.id}`);
  });
});
