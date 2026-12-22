/**
 * Inventário do banco (scripts/inventario-lib.ts): compara o banco com o conteúdo original.
 * Sem banco, sem rede. Rodar: npm run test:seguranca
 */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { compararComSeed, esperadoDoSeed, formatarInventario, parseAuthorNames, type LinhasDoBanco } from "../scripts/inventario-lib";

const esp = esperadoDoSeed();
const exato = (): LinhasDoBanco => ({
  books: [...esp.books].map(([id, title]) => ({ id, title })),
  articles: [...esp.articles].map(([id, title]) => ({ id, title })),
  collections: [...esp.collections].map((slug) => ({ slug })),
  authors: [...esp.authors].map((name) => ({ name, livros: 1 })),
});

describe("conteúdo esperado (seed)", () => {
  it("tem os números conhecidos do site: 22 livros, 2 notícias, 5 coleções, 15 autores", () => {
    assert.equal(esp.books.size, 22);
    assert.equal(esp.articles.size, 2);
    assert.equal(esp.collections.size, 5);
    assert.equal(esp.authors.size, 15);
  });
  it("os livros mantêm os IDs 100 a 121 e o título sem '(esgotado)'", () => {
    assert.deepEqual([...esp.books.keys()].sort((a, b) => a - b), Array.from({ length: 22 }, (_, i) => 100 + i));
    for (const t of esp.books.values()) assert.doesNotMatch(t, /esgotado/i);
  });
});

describe("parseAuthorNames (mesma regra do seed.ts)", () => {
  it("separa por / e por - e ignora a marca de organizadores", () => {
    assert.deepEqual(parseAuthorNames("Ana / Bia"), ["Ana", "Bia"]);
    assert.deepEqual(parseAuthorNames("Ana - Bia (Organizadores)"), ["Ana", "Bia"]);
    assert.deepEqual(parseAuthorNames("Ana / Bia [Organizadores]"), ["Ana", "Bia"]);
    assert.deepEqual(parseAuthorNames("Maria-Clara"), ["Maria-Clara"]); // hífen sem espaços faz parte do nome
  });
  it("não diverge do seed.ts: as duas expressões regulares são idênticas", () => {
    const seed = readFileSync(join(__dirname, "..", "prisma", "seed.ts"), "utf8");
    const lib = readFileSync(join(__dirname, "..", "scripts", "inventario-lib.ts"), "utf8");
    for (const trecho of ["/[[(]\\s*organizadores?\\s*[\\])]/gi", ".split(/\\s+[/-]\\s+/)"]) {
      assert.ok(seed.includes(trecho), `seed.ts mudou: ${trecho}`);
      assert.ok(lib.includes(trecho), `inventario-lib.ts não tem: ${trecho}`);
    }
  });
});

describe("compararComSeed", () => {
  it("banco idêntico ao conteúdo original: tudo limpo", () => {
    const { limpo, linhas } = formatarInventario(compararComSeed(exato()));
    assert.equal(limpo, true, linhas.join("\n"));
    assert.ok(linhas.every((l) => l.startsWith("OK")));
  });
  it("livro de teste a mais aparece como SOBRANDO, com id e título", () => {
    const rows = exato();
    rows.books.push({ id: 7, title: "Zz Livro de teste" });
    const inv = compararComSeed(rows);
    assert.deepEqual(inv.livros.sobrando, ["id 7: Zz Livro de teste"]);
    assert.equal(inv.livros.total, 23);
    assert.equal(formatarInventario(inv).limpo, false);
  });
  it("troca enganosa: um original sumiu e um de teste entrou (o total continua 22) NÃO é 'OK'", () => {
    const rows = exato();
    rows.books = [...rows.books.filter((b) => b.id !== 110), { id: 5, title: "Zz de teste" }];
    const inv = compararComSeed(rows);
    assert.equal(inv.livros.total, inv.livros.esperado);
    assert.equal(inv.livros.sobrando.length, 1);
    assert.equal(inv.livros.faltando.length, 1);
    const { limpo, linhas } = formatarInventario(inv);
    assert.equal(limpo, false);
    assert.ok(linhas.some((l) => l.startsWith("ATENÇÃO") && l.includes("livros")));
  });
  it("livro original apagado aparece como FALTANDO", () => {
    const rows = exato();
    rows.books = rows.books.filter((b) => b.id !== 105);
    assert.equal(compararComSeed(rows).livros.faltando.length, 1);
    assert.match(compararComSeed(rows).livros.faltando[0], /^id 105:/);
  });
  it("título alterado aparece como EDITADO (o dado do cliente não é confundido com teste)", () => {
    const rows = exato();
    rows.articles[0] = { ...rows.articles[0], title: "Título novo" };
    const inv = compararComSeed(rows);
    assert.equal(inv.noticias.editados.length, 1);
    assert.match(inv.noticias.editados[0], /virou "Título novo"/);
    assert.deepEqual(inv.noticias.sobrando, []);
  });
  it("coleção e autor a mais; autor sem livro é marcado", () => {
    const rows = exato();
    rows.collections.push({ slug: "zz-colecao" });
    rows.authors.push({ name: "Zz Autor", livros: 0 }, { name: "Zz Outro", livros: 3 });
    const inv = compararComSeed(rows);
    assert.deepEqual(inv.colecoes.sobrando, ["zz-colecao"]);
    assert.deepEqual(inv.autores.sobrando, ["Zz Autor (sem nenhum livro)", "Zz Outro (3 livro(s))"]);
  });
  it("banco vazio: tudo FALTANDO", () => {
    const inv = compararComSeed({ books: [], articles: [], collections: [], authors: [] });
    assert.equal(inv.livros.faltando.length, 22);
    assert.equal(inv.autores.faltando.length, 15);
    assert.equal(formatarInventario(inv).limpo, false);
  });
});

describe("relatório", () => {
  it("só traz títulos e nomes públicos: nada de e-mail, senha ou endereço de banco", () => {
    const rows = exato();
    rows.books.push({ id: 9, title: "Zz sobra" });
    const texto = formatarInventario(compararComSeed(rows)).linhas.join("\n");
    assert.doesNotMatch(texto, /@|postgres|senha|password/i);
  });
});
