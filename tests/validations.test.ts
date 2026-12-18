/**
 * Testes dos limites e formatos dos formulários (achado 5.2-E da auditoria).
 * Não precisam de banco nem de rede. Rodar: npm run test:seguranca
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readStoredSections } from "../src/lib/article-form";
import { articleSchema, articleSectionSchema } from "../src/lib/validations/article";
import { authorSchema } from "../src/lib/validations/author";
import { bookSchema } from "../src/lib/validations/book";
import { collectionSchema } from "../src/lib/validations/collection";
import { imageRef, isAllowedImageRef, optionalImageRef } from "../src/lib/validations/common";
import { authorInfo } from "../prisma/seed-data/authors";
import { noticias } from "../prisma/seed-data/noticias";
import { projects } from "../prisma/seed-data/projects";

const CLOUD = "https://res.cloudinary.com/minhaconta/image/upload/v1/arlivre/abc.webp";
const ok = (s: { safeParse: (v: unknown) => { success: boolean } }, v: unknown) => s.safeParse(v).success;

describe("imageRef: só caminho do site ou Cloudinary", () => {
  const aceitas = [
    "/img/capa.jpg",
    "/img/livros/capa-1.png",
    CLOUD,
    "https://res.cloudinary.com/minhaconta/image/upload/c_limit,w_320,f_auto/v1/arlivre/abc.webp",
  ];
  const recusadas = [
    "//outro-site.com/x.jpg", // protocolo relativo
    "https://evil.com/x.jpg", // outro host
    "https://upload.wikimedia.org/x.jpg", // host que não vem do painel
    "https://res.cloudinary.com.evil.com/image/upload/x.jpg", // hostname só "parecido"
    "https://evil.com/res.cloudinary.com/image/upload/x.jpg", // nome no caminho, não no host
    "https://user:senha@res.cloudinary.com/c/image/upload/x.jpg", // credenciais na URL
    "https://user@res.cloudinary.com/c/image/upload/x.jpg", // só usuário
    "https://:senha@res.cloudinary.com/c/image/upload/x.jpg", // só senha
    "https://res.cloudinary.com:8443/c/image/upload/x.jpg", // porta
    "http://res.cloudinary.com/c/image/upload/x.jpg", // sem https
    "https://res.cloudinary.com/c/raw/upload/x.js", // não é imagem
    "https://res.cloudinary.com/c/video/upload/x.mp4",
    "javascript:alert(1)",
    "data:image/svg+xml,<svg/>",
    "/img/../../etc/passwd", // sobe de pasta
    "/img/a b.jpg", // espaço
    "/\\evil.com/x.jpg", // barra invertida: alguns navegadores tratam como "//"
    "img/sem-barra.jpg",
    "",
  ];
  for (const v of aceitas) it(`aceita ${v}`, () => assert.ok(ok(imageRef, v)));
  for (const v of recusadas) it(`recusa ${JSON.stringify(v)}`, () => assert.equal(ok(imageRef, v), false));

  it("recusa endereço acima de 500 caracteres (local ou Cloudinary)", () => {
    assert.equal(ok(imageRef, "/img/" + "a".repeat(496)), false);
    assert.equal(ok(imageRef, CLOUD + "?x=" + "a".repeat(500)), false);
    assert.ok(ok(imageRef, "/img/" + "a".repeat(494)));
  });
  it("o limite de 500 vale em duas camadas: no schema (.max) e na função isAllowedImageRef", () => {
    // A função sozinha (usada por outros códigos) também precisa recusar.
    assert.equal(isAllowedImageRef("/img/" + "a".repeat(496)), false);
    assert.ok(isAllowedImageRef("/img/" + "a".repeat(494)));
    // E o schema dá a mensagem de "muito longo" (vem do .max, não do refine).
    const r = imageRef.safeParse("/img/" + "a".repeat(600));
    assert.equal(r.success, false);
    if (!r.success) assert.ok(r.error.issues.some((i) => /muito longo/.test(i.message)));
  });

  it("a versão opcional aceita vazio e continua recusando host de fora", () => {
    assert.ok(ok(optionalImageRef, ""));
    assert.ok(ok(optionalImageRef, undefined));
    assert.equal(ok(optionalImageRef, "https://evil.com/x.jpg"), false);
  });

  it("todas as imagens que já existem no seed continuam válidas", () => {
    const refs = [
      ...projects.map((p) => p.img),
      ...noticias.map((n) => n.miniatureImg),
      ...noticias.flatMap((n) => (n.sections as { img?: string }[]).map((s) => s.img)),
      ...Object.values(authorInfo).map((a) => a.image),
    ].filter((v): v is string => typeof v === "string" && v !== "");
    assert.ok(refs.length > 30, "o seed deveria ter várias imagens");
    for (const r of refs) assert.ok(ok(imageRef, r), `imagem do seed recusada: ${r}`);
  });
});

describe("notícia: limites de tamanho", () => {
  const secao = { texto: "oi" };
  const base = {
    title: "T",
    sections: [secao],
    thumbnail: "/img/x.jpg",
  };
  it("a base mínima é válida", () => assert.ok(ok(articleSchema, base)));
  it("texto de seção: 20.000 passa, 20.001 não", () => {
    assert.ok(ok(articleSectionSchema, { texto: "a".repeat(20_000) }));
    assert.equal(ok(articleSectionSchema, { texto: "a".repeat(20_001) }), false);
  });
  it("legenda: 500 passa, 501 não", () => {
    assert.ok(ok(articleSectionSchema, { texto: "a", legenda: "l".repeat(500) }));
    assert.equal(ok(articleSectionSchema, { texto: "a", legenda: "l".repeat(501) }), false);
  });
  it("texto final: 10.000 passa, 10.001 não", () => {
    assert.ok(ok(articleSchema, { ...base, closingText: "c".repeat(10_000) }));
    assert.equal(ok(articleSchema, { ...base, closingText: "c".repeat(10_001) }), false);
  });
  it("seções: 60 passam, 61 não", () => {
    assert.ok(ok(articleSchema, { ...base, sections: Array(60).fill(secao) }));
    assert.equal(ok(articleSchema, { ...base, sections: Array(61).fill(secao) }), false);
  });
  it("as notícias do seed continuam válidas nos novos limites", () => {
    for (const n of noticias) {
      const secoes = (n.sections as { texto?: string; img?: string; legenda?: string }[]).map((s) => ({
        texto: s.texto ?? "",
        img: s.img,
        legenda: s.legenda,
      }));
      assert.ok(
        ok(articleSchema, { title: n.title, sections: secoes, closingText: n.endtxt, thumbnail: n.miniatureImg }),
        `notícia do seed recusada: ${n.title}`,
      );
    }
  });
});

describe("ordem de exibição e ids (evitam erro 500 do Prisma)", () => {
  const autor = { name: "A" };
  const colecao = { slug: "a", title: "T", description: "D" };
  it("autor: sortOrder entre -100000 e 100000", () => {
    assert.ok(ok(authorSchema, { ...autor, sortOrder: "100000" }));
    assert.ok(ok(authorSchema, { ...autor, sortOrder: "-100000" }));
    assert.equal(ok(authorSchema, { ...autor, sortOrder: "100001" }), false);
    assert.equal(ok(authorSchema, { ...autor, sortOrder: "-100001" }), false);
    assert.equal(ok(authorSchema, { ...autor, sortOrder: "99999999999" }), false);
  });
  it("coleção: sortOrder com o mesmo limite", () => {
    assert.ok(ok(collectionSchema, { ...colecao, sortOrder: "100000" }));
    assert.equal(ok(collectionSchema, { ...colecao, sortOrder: "2147483648" }), false);
  });
  it("coleção: slug de até 80 caracteres", () => {
    assert.ok(ok(collectionSchema, { ...colecao, slug: "a".repeat(80) }));
    assert.equal(ok(collectionSchema, { ...colecao, slug: "a".repeat(81) }), false);
  });
});

describe("livro: autores e ids", () => {
  const base = {
    title: "T",
    description: "D",
    year: "2024",
    coverImage: "/img/x.jpg",
    collectionId: "1",
    authors: [{ authorId: 1 }],
  };
  it("a base mínima é válida", () => assert.ok(ok(bookSchema, base)));
  it("recusa o mesmo autor duas vezes (violação de unique viraria erro 500)", () => {
    assert.equal(ok(bookSchema, { ...base, authors: [{ authorId: 1 }, { authorId: "1", role: "ORGANIZER" }] }), false);
    assert.ok(ok(bookSchema, { ...base, authors: [{ authorId: 1 }, { authorId: 2 }] }));
  });
  it("no máximo 30 autores", () => {
    const lista = (n: number) => Array.from({ length: n }, (_, i) => ({ authorId: i + 1 }));
    assert.ok(ok(bookSchema, { ...base, authors: lista(30) }));
    assert.equal(ok(bookSchema, { ...base, authors: lista(31) }), false);
  });
  it("authorId e collectionId acima do int4 são recusados", () => {
    assert.ok(ok(bookSchema, { ...base, collectionId: "2147483647" }));
    assert.equal(ok(bookSchema, { ...base, collectionId: "2147483648" }), false);
    assert.equal(ok(bookSchema, { ...base, authors: [{ authorId: 2147483648 }] }), false);
  });
});

describe("readStoredSections: seções quebradas não apagam as boas", () => {
  const boa1 = { texto: "primeira", img: CLOUD, legenda: "foto" };
  const boa2 = { texto: "segunda" };
  it("lista toda válida: nada descartado", () => {
    const r = readStoredSections([boa1, boa2]);
    assert.equal(r.dropped, 0);
    assert.deepEqual(r.sections, [
      { texto: "primeira", img: CLOUD, legenda: "foto" },
      { texto: "segunda", img: "", legenda: "" },
    ]);
  });
  it("UMA seção quebrada: as outras aparecem e o aviso conta 1", () => {
    const r = readStoredSections([boa1, { texto: "", img: "https://evil.com/x.jpg" }, boa2]);
    assert.equal(r.dropped, 1);
    assert.equal(r.sections.length, 2);
    assert.equal(r.sections[0].texto, "primeira");
    assert.equal(r.sections[1].texto, "segunda");
  });
  it("conta cada item inválido (nulo, texto solto, número, objeto vazio)", () => {
    const r = readStoredSections([boa1, null, "oi", 7, {}]);
    assert.equal(r.dropped, 4);
    assert.equal(r.sections.length, 1);
  });
  it("valor que não é lista: nada a aproveitar; avisa só se havia algo", () => {
    assert.deepEqual(readStoredSections(null), { sections: [], dropped: 0 });
    assert.deepEqual(readStoredSections(undefined), { sections: [], dropped: 0 });
    assert.deepEqual(readStoredSections({ a: 1 }), { sections: [], dropped: 1 });
    assert.deepEqual(readStoredSections("texto"), { sections: [], dropped: 1 });
  });
  it("lista vazia não gera aviso", () => {
    assert.deepEqual(readStoredSections([]), { sections: [], dropped: 0 });
  });
  it("as seções do seed são lidas sem descarte", () => {
    for (const n of noticias) {
      const r = readStoredSections(n.sections);
      assert.equal(r.dropped, 0, `seção descartada em: ${n.title}`);
    }
  });
});
