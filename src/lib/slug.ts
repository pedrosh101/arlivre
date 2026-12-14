/**
 * Título => trecho da URL. "Bebete Bezos" => "bebete-bezos".
 * Tira acentos, usa só a-z, 0-9 e hífen, e limita o tamanho. Um slug só com
 * números ganha o prefixo "livro-", para nunca ser confundido com um ID antigo
 * (as URLs /livro/100 continuam valendo e redirecionam).
 *
 * ATENÇÃO: a migration 20261209000000_book_slug reproduz esta mesma regra em SQL
 * para os livros que já existiam. Ao mudar uma, mude a outra.
 */
export const SLUG_MAX = 80;

export function slugify(input: string): string {
  let s = input
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
  if (s.length > SLUG_MAX) s = s.slice(0, SLUG_MAX).replace(/-+$/g, "");
  if (!s) s = "livro";
  if (/^\d+$/.test(s)) s = `livro-${s}`;
  return s;
}

/** Devolve `base`, ou `base-2`, `base-3`... o primeiro que não estiver em `taken`. */
export function uniqueSlug(base: string, taken: ReadonlySet<string>): string {
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) {
    const candidate = `${base}-${n}`;
    if (!taken.has(candidate)) return candidate;
  }
}

/** Formato aceito para um slug (usado ao validar o que vem do banco/formulário). */
export const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
