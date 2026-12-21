/**
 * Testes de segurança (achados 5.1 da auditoria). Não precisam de banco nem de rede.
 * Rodar: npm run test:seguranca
 */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { createRequire } from "node:module";
import { join } from "node:path";
import { describe, it } from "node:test";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ItalicizedText } from "../src/app/components/italicized-text";
import { safeHttpUrl } from "../src/lib/safe-url";
import { articleSchema } from "../src/lib/validations/article";
import { bookSchema } from "../src/lib/validations/book";
import { optionalUrl } from "../src/lib/validations/common";
import { noticias } from "../prisma/seed-data/noticias";
import { projects } from "../prisma/seed-data/projects";

// Endereços que NUNCA podem virar link. Inclui os truques que o navegador aceita:
// maiúsculas, espaço antes, tab/quebra de linha no meio do "javascript".
const PERIGOSOS = [
  "javascript:alert(1)",
  "JaVaScRiPt:alert(1)",
  "  javascript:alert(1)",
  "java\tscript:alert(1)",
  "java\nscript:alert(1)",
  "data:text/html,<script>alert(1)</script>",
  "vbscript:msgbox(1)",
  "file:///etc/passwd",
  "ftp://exemplo.com/arquivo",
  "//site-externo.com/x",
  "/caminho/relativo",
  "https://",
  "não é um link",
];

const SEGUROS = [
  "https://www.amazon.com.br/dp/6500660609",
  "http://exemplo.com.br/a?b=c&d=e",
  "https://wa.me/5531999999999?text=Ol%C3%A1%20tudo%20bem",
];

describe("optionalUrl (Zod): só http e https", () => {
  for (const url of PERIGOSOS) {
    it(`recusa ${JSON.stringify(url)}`, () => {
      assert.equal(optionalUrl.safeParse(url).success, false);
    });
  }

  for (const url of SEGUROS) {
    it(`aceita ${url}`, () => {
      assert.equal(optionalUrl.safeParse(url).success, true);
    });
  }

  it("campo vazio continua valendo (link é opcional)", () => {
    for (const vazio of ["", "   ", undefined]) {
      const r = optionalUrl.safeParse(vazio);
      assert.ok(r.success);
      if (r.success) assert.equal(r.data, undefined);
    }
  });

  it("recusa link gigante", () => {
    assert.equal(optionalUrl.safeParse(`https://exemplo.com/${"a".repeat(2100)}`).success, false);
  });

  it("a mensagem de erro é em português e não repete o que foi digitado", () => {
    const r = optionalUrl.safeParse("javascript:alert(1)");
    assert.ok(!r.success);
    if (!r.success) {
      const msg = r.error.issues[0].message;
      assert.match(msg, /http/);
      assert.ok(!msg.includes("alert"));
    }
  });

  it("todos os links que já existem no seed continuam válidos", () => {
    const links = [
      ...projects.flatMap((p) => [p.buy, p.whats]),
      ...noticias.map((n) => (n as { link?: string }).link),
    ].filter((v): v is string => typeof v === "string" && v.trim() !== "");
    assert.ok(links.length > 20, "o seed deveria ter vários links");
    for (const link of links) {
      assert.equal(optionalUrl.safeParse(link).success, true, `link do seed recusado: ${link}`);
    }
  });
});

describe("os formulários usam a regra de links", () => {
  const livroValido = {
    title: "Livro",
    description: "Descrição",
    year: 2020,
    coverImage: "/img/capa.jpg",
    collectionId: 1,
    authors: [{ authorId: 1 }],
  };

  it("livro: buyUrl e whatsappUrl com javascript: são recusados e o erro aponta o campo", () => {
    for (const campo of ["buyUrl", "whatsappUrl"] as const) {
      const r = bookSchema.safeParse({ ...livroValido, [campo]: "javascript:alert(1)" });
      assert.ok(!r.success, campo);
      if (!r.success) assert.deepEqual(r.error.issues[0].path, [campo]);
    }
  });

  it("livro com links https é aceito", () => {
    assert.ok(bookSchema.safeParse({ ...livroValido, buyUrl: SEGUROS[0], whatsappUrl: SEGUROS[2] }).success);
  });

  it("notícia: externalUrl com javascript: ou data: é recusado", () => {
    for (const url of ["javascript:alert(1)", "data:text/html,x"]) {
      assert.equal(articleSchema.shape.externalUrl.safeParse(url).success, false, url);
    }
  });
});

describe("safeHttpUrl (segunda trava, na hora de mostrar o link)", () => {
  it("só devolve http e https", () => {
    for (const url of SEGUROS) assert.equal(safeHttpUrl(url), url);
  });

  it("descarta tudo que não for http(s), inclusive os truques do navegador", () => {
    for (const url of PERIGOSOS) assert.equal(safeHttpUrl(url), undefined, JSON.stringify(url));
  });

  it("vazio, nulo e indefinido viram undefined", () => {
    for (const v of ["", "  ", null, undefined]) assert.equal(safeHttpUrl(v), undefined);
  });
});

describe("ItalicizedText: texto digitado nunca vira HTML", () => {
  const html = (text: string, terms = ["exemplos", "exemplo", "poeticidade"]) =>
    renderToStaticMarkup(React.createElement(ItalicizedText, { text, terms }));

  it("escapa <img onerror> e <script> digitados no título", () => {
    for (const ataque of [
      "<img src=x onerror=alert(1)>",
      "<script>alert(1)</script>",
      '"><svg onload=alert(1)>',
      "<a href=\"javascript:alert(1)\">clique</a>",
    ]) {
      const saida = html(`${ataque} exemplo`);
      assert.ok(!/<(img|script|svg|a)[\s>]/i.test(saida), `HTML vazou: ${saida}`);
      assert.ok(saida.includes("&lt;"), saida);
    }
  });

  it("continua colocando as palavras em itálico, sem diferenciar maiúsculas", () => {
    assert.equal(html("Um exemplo e Exemplos"), "Um <em>exemplo</em> e <em>Exemplos</em>");
    assert.equal(html("A poeticidade"), "A <em>poeticidade</em>");
  });

  it("'exemplos' inteiro é pego antes de 'exemplo'", () => {
    assert.equal(html("exemplos"), "<em>exemplos</em>");
  });

  it("texto sem palavras da lista fica igual (já escapado)", () => {
    assert.equal(html("Ar & Livre"), "Ar &amp; Livre");
  });

  it("os termos são tratados como texto, não como expressão regular", () => {
    assert.equal(html("axb a.b", ["a.b"]), "axb <em>a.b</em>");
  });
});

describe("regressão: nenhum HTML cru no código do site", () => {
  const listar = (dir: string): string[] =>
    readdirSync(dir).flatMap((nome) => {
      const caminho = join(dir, nome);
      return statSync(caminho).isDirectory() ? listar(caminho) : /\.(ts|tsx)$/.test(nome) ? [caminho] : [];
    });

  it("src/ não usa dangerouslySetInnerHTML nem atribui innerHTML", () => {
    for (const arquivo of listar("src")) {
      const codigo = readFileSync(arquivo, "utf8");
      assert.ok(!/dangerouslySetInnerHTML\s*=/.test(codigo), `${arquivo} usa dangerouslySetInnerHTML`);
      assert.ok(!/\.innerHTML\s*=/.test(codigo), `${arquivo} atribui innerHTML`);
    }
  });
});

describe("cabeçalhos de segurança (next.config.js, em produção)", () => {
  (process.env as Record<string, string | undefined>).NODE_ENV = "production";
  const config = createRequire(import.meta.url)("../next.config.js");
  type Regra = { source: string; headers: { key: string; value: string }[] };
  const valor = (regra: Regra, chave: string) => regra.headers.find((h) => h.key === chave)?.value;

  it("o site inteiro recebe os cabeçalhos básicos", async () => {
    const regras: Regra[] = await config.headers();
    const site = regras.find((r) => r.source === "/:path*");
    assert.ok(site, "falta a regra do site inteiro");
    assert.equal(valor(site, "X-Content-Type-Options"), "nosniff");
    assert.equal(valor(site, "X-Frame-Options"), "DENY");
    assert.equal(valor(site, "Referrer-Policy"), "strict-origin-when-cross-origin");
    assert.match(valor(site, "Strict-Transport-Security") ?? "", /^max-age=\d{7,}/);
    assert.match(valor(site, "Permissions-Policy") ?? "", /camera=\(\)/);
  });

  it("a CSP existe, libera só as origens de imagem conhecidas e não tem unsafe-eval", async () => {
    const regras: Regra[] = await config.headers();
    const site = regras.find((r) => r.source === "/:path*")!;
    const csp = site.headers.find((h) => /^Content-Security-Policy/.test(h.key));
    assert.ok(csp, "falta a CSP");
    assert.equal(csp.key, "Content-Security-Policy", "em produção a CSP precisa BLOQUEAR, não só observar (Report-Only)");
    for (const parte of [
      "default-src 'self'",
      "object-src 'none'",
      "base-uri 'self'",
      "form-action 'self'",
      "frame-ancestors 'none'",
      "https://res.cloudinary.com",
      "https://upload.wikimedia.org",
    ]) {
      assert.ok(csp.value.includes(parte), `CSP sem: ${parte}`);
    }
    assert.ok(!csp.value.includes("unsafe-eval"), "unsafe-eval só vale em desenvolvimento");
    assert.ok(!/\*/.test(csp.value), "a CSP não deve ter curinga");
  });

  it("painel e login mantêm cache desligado, referrer interno e noindex, além dos cabeçalhos do site", async () => {
    const regras: Regra[] = await config.headers();
    for (const source of ["/admin/:path*", "/login"]) {
      const r = regras.find((x) => x.source === source);
      assert.ok(r, source);
      assert.equal(valor(r, "Cache-Control"), "no-store");
      assert.equal(valor(r, "Referrer-Policy"), "same-origin");
      assert.equal(valor(r, "X-Robots-Tag"), "noindex, nofollow");
      assert.equal(valor(r, "X-Frame-Options"), "DENY");
      assert.ok(r.headers.some((h) => h.key === "Content-Security-Policy"), `${source}: CSP precisa bloquear`);
      const chaves = r.headers.map((h) => h.key);
      assert.equal(new Set(chaves).size, chaves.length, "chave de cabeçalho repetida");
    }
  });
});

describe("CSP em desenvolvimento só observa (a recarga automática do Next não pode ser bloqueada)", () => {
  it("com NODE_ENV=development: Report-Only e 'unsafe-eval' só aqui", () => {
    const saida = execFileSync(
      process.execPath,
      ["-e", "require('./next.config.js').headers().then((r) => console.log(JSON.stringify(r)))"],
      { env: { ...process.env, NODE_ENV: "development" }, encoding: "utf8" },
    );
    const regras = JSON.parse(saida) as { source: string; headers: { key: string; value: string }[] }[];
    const site = regras.find((r) => r.source === "/:path*")!;
    const chaves = site.headers.filter((h) => /^Content-Security-Policy/.test(h.key));
    assert.equal(chaves.length, 1);
    assert.equal(chaves[0].key, "Content-Security-Policy-Report-Only");
    assert.ok(chaves[0].value.includes("'unsafe-eval'"));
  });
});
