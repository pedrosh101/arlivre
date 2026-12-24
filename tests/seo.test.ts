/**
 * robots.txt e sitemap.xml (lógica em src/lib/site.ts). Sem banco e sem rede.
 * Rodar: npm run test:seguranca
 */
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { describe, it } from "node:test";
import { buildRobots, buildSitemap, PRIVATE_PATHS, siteOrigin, STATIC_PUBLIC_PATHS } from "../src/lib/site";

const RAIZ = join(__dirname, "..");
const slugs = { books: ["bebete-bezos", "br-clitoris"], articles: ["devir-teatro"], collections: ["ambulante"] };

describe("siteOrigin", () => {
  const casos: [string | undefined, string | null][] = [
    ["https://arlivre.com.br", "https://arlivre.com.br"],
    ["https://arlivre.com.br/", "https://arlivre.com.br"],
    ["https://arlivre.com.br/admin?x=1#y", "https://arlivre.com.br"],
    ["http://localhost:3000", "http://localhost:3000"],
    ["https://feat-banco--arlivre.netlify.app", "https://feat-banco--arlivre.netlify.app"],
    [undefined, null],
    ["", null],
    ["isto-nao-e-url", null],
    ["javascript:alert(1)", null],
    ["ftp://arlivre.com.br", null],
  ];
  for (const [entrada, saida] of casos) {
    it(`${JSON.stringify(entrada)} -> ${JSON.stringify(saida)}`, () => assert.equal(siteOrigin(entrada), saida));
  }
});

describe("robots.txt", () => {
  it("libera o site e pede para robôs não entrarem em /admin, /login e /api/", () => {
    const r = buildRobots("https://arlivre.com.br");
    const regra = r.rules as { userAgent: string; allow: string; disallow: string[] };
    assert.equal(regra.userAgent, "*");
    assert.equal(regra.allow, "/");
    for (const p of ["/admin", "/login", "/api/"]) assert.ok(regra.disallow.includes(p), p);
    assert.deepEqual([...PRIVATE_PATHS].sort(), [...regra.disallow].sort());
  });
  it("aponta para o sitemap com endereço absoluto", () => {
    assert.equal(buildRobots("https://arlivre.com.br").sitemap, "https://arlivre.com.br/sitemap.xml");
  });
  it("sem endereço público, não inventa linha de sitemap", () => {
    assert.equal(buildRobots(null).sitemap, undefined);
    assert.ok(buildRobots(null).rules);
  });
});

describe("sitemap.xml", () => {
  const urls = (o: string | null = "https://arlivre.com.br", s = slugs) => buildSitemap(o, s).map((e) => e.url);

  it("lista as páginas fixas, as coleções, os livros e as notícias, com endereço absoluto", () => {
    const u = urls();
    for (const p of STATIC_PUBLIC_PATHS) assert.ok(u.includes(`https://arlivre.com.br${p}`), p);
    assert.ok(u.includes("https://arlivre.com.br/livro/bebete-bezos"));
    assert.ok(u.includes("https://arlivre.com.br/livro/br-clitoris"));
    assert.ok(u.includes("https://arlivre.com.br/noticias/devir-teatro"));
    assert.ok(u.includes("https://arlivre.com.br/colecoes/ambulante"));
    assert.equal(u.length, STATIC_PUBLIC_PATHS.length + 4);
    for (const x of u) assert.ok(x.startsWith("https://arlivre.com.br/"), x);
  });
  it("nunca lista painel, login ou API", () => {
    for (const x of urls()) assert.doesNotMatch(x, /\/(admin|login|api)(\/|$)/);
    // mesmo que alguém cadastre um slug parecido, ele vira /livro/admin e não /admin
    for (const x of urls("https://arlivre.com.br", { ...slugs, books: ["admin", "login"] })) {
      assert.doesNotMatch(x, /^https:\/\/arlivre\.com\.br\/(admin|login|api)(\/|$)/);
    }
  });
  it("codifica caracteres estranhos e remove repetidos", () => {
    const u = urls("https://arlivre.com.br", { books: ["a b", "dup", "dup"], articles: ["n b"], collections: ["c b"] });
    assert.ok(u.includes("https://arlivre.com.br/livro/a%20b"));
    assert.ok(u.includes("https://arlivre.com.br/noticias/n%20b"));
    assert.ok(u.includes("https://arlivre.com.br/colecoes/c%20b"));
    assert.equal(u.filter((x) => x.endsWith("/livro/dup")).length, 1);
  });
  it("sem endereço público, o sitemap fica vazio (melhor do que links para o lugar errado)", () => {
    assert.deepEqual(buildSitemap(null, slugs), []);
  });
});

describe("toda página pública da raiz está no sitemap", () => {
  const app = join(RAIZ, "src", "app");
  const fora = new Set(["admin", "login", "api", "components"]);
  const paginas = readdirSync(app)
    .filter((n) => statSync(join(app, n)).isDirectory() && !fora.has(n) && !n.startsWith("[") && !n.startsWith("_"))
    .filter((n) => existsSync(join(app, n, "page.tsx")))
    .map((n) => `/${n}`);

  it("achou as páginas existentes", () => assert.ok(paginas.length >= 4, paginas.join(",")));
  it("cada uma está em STATIC_PUBLIC_PATHS (página nova esquecida no sitemap falha aqui)", () => {
    for (const p of paginas) assert.ok((STATIC_PUBLIC_PATHS as readonly string[]).includes(p), `${p} não está no sitemap`);
  });
  it("e cada caminho fixo do sitemap ainda existe", () => {
    for (const p of STATIC_PUBLIC_PATHS) {
      if (p === "/") assert.ok(existsSync(join(app, "page.tsx")));
      else assert.ok(existsSync(join(app, p.slice(1), "page.tsx")), `${p} não existe mais`);
    }
  });
});

describe("os arquivos de rota usam estas funções", () => {
  it("robots.ts e sitemap.ts só juntam o NEXTAUTH_URL com src/lib/site", () => {
    const r = readFileSync(join(RAIZ, "src/app/robots.ts"), "utf8");
    const s = readFileSync(join(RAIZ, "src/app/sitemap.ts"), "utf8");
    assert.match(r, /buildRobots\(siteOrigin\(env\.NEXTAUTH_URL\)\)/);
    assert.match(s, /buildSitemap\(origin,/);
    assert.match(s, /export const revalidate = 3600/);
  });
});
