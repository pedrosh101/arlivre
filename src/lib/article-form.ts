import { firstIssueMessage } from "@/lib/form-errors";
import { articleSchema, type ArticleInput } from "@/lib/validations/article";

export type ArticleFormData = ArticleInput & { publishedAt: Date };
export type ParsedArticleForm = { ok: true; data: ArticleFormData } | { ok: false; error: string };

const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");

/** "2026-03-15" => 15/03/2026 ao meio-dia em UTC (evita virar o dia por fuso horário). */
export function parseDateInput(v: string): Date | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  const d = new Date(`${v}T12:00:00.000Z`);
  return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v ? null : d;
}

export const toDateInput = (d: Date) => d.toISOString().slice(0, 10);

export function parseArticleForm(fd: FormData): ParsedArticleForm {
  let raw: unknown = [];
  try {
    raw = JSON.parse(str(fd, "sectionsJson") || "[]");
  } catch {
    return { ok: false, error: "Seções: lista inválida. Recarregue a página e tente de novo." };
  }
  if (!Array.isArray(raw)) return { ok: false, error: "Seções: lista inválida." };
  // Seção totalmente em branco (sem texto, imagem ou legenda) é descartada, não é erro.
  const sections = raw.filter((s) => {
    const o = (s ?? {}) as Record<string, unknown>;
    return [o.texto, o.img, o.legenda].some((v) => typeof v === "string" && v.trim() !== "");
  });

  const publishedAt = parseDateInput(str(fd, "publishedAt").trim());
  if (!publishedAt) return { ok: false, error: "Data: informe uma data válida." };

  const parsed = articleSchema.safeParse({
    title: str(fd, "title"),
    subtitle: str(fd, "subtitle"),
    authorName: str(fd, "authorName"),
    sections,
    closingText: str(fd, "closingText"),
    externalUrl: str(fd, "externalUrl"),
    inMagazine: fd.get("inMagazine") === "on",
    thumbnail: str(fd, "thumbnail"),
    published: fd.get("published") === "on",
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: firstIssueMessage(
        parsed.error,
        {
          title: "Título",
          subtitle: "Subtítulo",
          authorName: "Autor do texto",
          sections: "Seções",
          closingText: "Texto final",
          externalUrl: "Link externo",
          thumbnail: "Miniatura",
        },
        { sections: "Seção" },
      ),
    };
  }
  return { ok: true, data: { ...parsed.data, publishedAt } };
}
