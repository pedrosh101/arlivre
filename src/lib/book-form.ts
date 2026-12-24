import { parsePriceToCents } from "@/lib/format";
import { bookSchema, type BookInput } from "@/lib/validations/book";

const LABELS: Record<string, string> = {
  title: "Título",
  description: "Descrição",
  year: "Ano",
  pages: "Páginas",
  priceCents: "Preço",
  coverImage: "Capa",
  buyUrl: "Link de compra",
  whatsappUrl: "Link do WhatsApp",
  collectionId: "Coleção",
  authors: "Autores",
};

export type ParsedBookForm = { ok: true; data: BookInput } | { ok: false; error: string };

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v : "";
};

/** Converte o que veio do formulário do painel (FormData) em um livro validado. */
export function parseBookForm(fd: FormData): ParsedBookForm {
  // Preço digitado como "60,00" (reais) vira centavos.
  const priceText = str(fd, "price").trim();
  let priceCents: number | undefined;
  if (priceText) {
    const cents = parsePriceToCents(priceText);
    if (cents == null || cents <= 0) return { ok: false, error: "Preço inválido. Use um valor como 60,00." };
    priceCents = cents;
  }

  // Os autores chegam como JSON: [{ authorId, role }, ...] na ordem escolhida.
  let authors: unknown = [];
  try {
    authors = JSON.parse(str(fd, "authorsJson") || "[]");
  } catch {
    return { ok: false, error: "Autores: lista inválida. Recarregue a página e tente de novo." };
  }
  if (Array.isArray(authors)) {
    const ids = authors.map((a) => (a as { authorId?: unknown })?.authorId);
    if (new Set(ids.map(String)).size !== ids.length) {
      return { ok: false, error: "Autores: o mesmo autor foi escolhido mais de uma vez." };
    }
  }

  const parsed = bookSchema.safeParse({
    title: str(fd, "title"),
    description: str(fd, "description"),
    year: str(fd, "year"),
    pages: str(fd, "pages"),
    priceCents,
    coverImage: str(fd, "coverImage"),
    buyUrl: str(fd, "buyUrl"),
    whatsappUrl: str(fd, "whatsappUrl"),
    soldOut: fd.get("soldOut") === "on",
    published: fd.get("published") === "on",
    collectionId: str(fd, "collectionId"),
    authors,
  });
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    const label = LABELS[String(issue.path[0])];
    return { ok: false, error: label ? `${label}: ${issue.message}` : issue.message };
  }
  return { ok: true, data: parsed.data };
}

