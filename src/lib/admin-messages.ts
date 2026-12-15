/** Mensagens de bloqueio de exclusão (usadas pelo serviço e pelas telas do painel). */
const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

export const authorInUseMessage = (name: string, books: number) =>
  `"${name}" está em ${books} ${plural(books, "livro", "livros")}. Tire-o dos livros (ou exclua-os) antes de apagar o autor.`;

export const collectionInUseMessage = (name: string, books: number) =>
  `"${name}" tem ${books} ${plural(books, "livro", "livros")}. Mude-${plural(books, "o", "os")} para outra coleção (ou exclua-${plural(books, "o", "os")}) antes de apagar a coleção.`;

/** Códigos aceitos em ?erro= (nunca texto livre vindo da URL). */
export const ERROR_CODES = ["em-uso", "inexistente"] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];
export const asErrorCode = (v: unknown): ErrorCode | null =>
  typeof v === "string" && (ERROR_CODES as readonly string[]).includes(v) ? (v as ErrorCode) : null;
