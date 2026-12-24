/**
 * Lógica (pura, sem banco) do inventário: compara o que está no banco com o conteúdo original do
 * site (prisma/seed-data, o mesmo que o seed grava). Usada por scripts/db-inventario.ts.
 */
import { featuredAuthorNames } from "../prisma/seed-data/authors";
import { colecoes } from "../prisma/seed-data/colecao";
import { noticias } from "../prisma/seed-data/noticias";
import { projects } from "../prisma/seed-data/projects";

/** Mesma regra do seed.ts para separar "A / B" e "A - B (Organizadores)" em nomes. */
export function parseAuthorNames(raw: string): string[] {
  const clean = raw.replace(/[[(]\s*organizadores?\s*[\])]/gi, "").trim();
  return clean
    .split(/\s+[/-]\s+/)
    .map((n) => n.trim())
    .filter(Boolean);
}

export type Esperado = {
  books: Map<number, string>; // id -> título (sem "(esgotado)", como o seed grava)
  articles: Map<number, string>;
  collections: Set<string>; // slugs
  authors: Set<string>; // nomes
};

export function esperadoDoSeed(): Esperado {
  const authors = new Set<string>(featuredAuthorNames);
  for (const p of projects) for (const n of parseAuthorNames(p.author)) authors.add(n);
  return {
    books: new Map(projects.map((p) => [p.id, p.title.replace(/\s*\(\s*esgotado\s*\)\s*/i, "").trim()])),
    articles: new Map(noticias.map((n) => [n.id, n.title])),
    collections: new Set(colecoes.map((c) => c.caminho)),
    authors,
  };
}

export type LinhasDoBanco = {
  books: { id: number; title: string }[];
  articles: { id: number; title: string }[];
  collections: { slug: string }[];
  authors: { name: string; livros: number }[];
};

export type Grupo = { total: number; esperado: number; sobrando: string[]; faltando: string[]; editados: string[] };
export type Inventario = { livros: Grupo; noticias: Grupo; colecoes: Grupo; autores: Grupo };

function grupoPorId(esp: Map<number, string>, rows: { id: number; title: string }[]): Grupo {
  const noBanco = new Map(rows.map((r) => [r.id, r.title]));
  return {
    total: rows.length,
    esperado: esp.size,
    sobrando: rows.filter((r) => !esp.has(r.id)).map((r) => `id ${r.id}: ${r.title}`),
    faltando: [...esp].filter(([id]) => !noBanco.has(id)).map(([id, t]) => `id ${id}: ${t}`),
    editados: rows.filter((r) => esp.has(r.id) && esp.get(r.id) !== r.title).map((r) => `id ${r.id}: "${esp.get(r.id)}" virou "${r.title}"`),
  };
}

function grupoPorChave(esp: Set<string>, noBanco: { chave: string; extra?: string }[]): Grupo {
  const presentes = new Set(noBanco.map((r) => r.chave));
  return {
    total: noBanco.length,
    esperado: esp.size,
    sobrando: noBanco.filter((r) => !esp.has(r.chave)).map((r) => (r.extra ? `${r.chave} (${r.extra})` : r.chave)),
    faltando: [...esp].filter((k) => !presentes.has(k)),
    editados: [],
  };
}

export function compararComSeed(rows: LinhasDoBanco, esp: Esperado = esperadoDoSeed()): Inventario {
  return {
    livros: grupoPorId(esp.books, rows.books),
    noticias: grupoPorId(esp.articles, rows.articles),
    colecoes: grupoPorChave(esp.collections, rows.collections.map((c) => ({ chave: c.slug }))),
    autores: grupoPorChave(
      esp.authors,
      rows.authors.map((a) => ({ chave: a.name, extra: a.livros === 0 ? "sem nenhum livro" : `${a.livros} livro(s)` })),
    ),
  };
}

/** Texto do relatório. Mostra só títulos e nomes públicos; nada de e-mail, senha ou endereço de banco. */
export function formatarInventario(inv: Inventario): { linhas: string[]; limpo: boolean } {
  const linhas: string[] = [];
  let limpo = true;
  for (const [nome, g] of Object.entries(inv) as [string, Grupo][]) {
    const ok = g.total === g.esperado && !g.sobrando.length && !g.faltando.length && !g.editados.length;
    if (!ok) limpo = false;
    linhas.push(`${ok ? "OK    " : "ATENÇÃO"} ${nome}: ${g.total} no banco, ${g.esperado} no conteúdo original`);
    for (const [rotulo, lista] of [["SOBRANDO (não existe no conteúdo original)", g.sobrando], ["FALTANDO (existe no original, não no banco)", g.faltando], ["EDITADOS", g.editados]] as const) {
      if (lista.length) {
        linhas.push(`         ${rotulo}:`);
        for (const item of lista) linhas.push(`           - ${item}`);
      }
    }
  }
  return { linhas, limpo };
}
