import { firstIssueMessage, parseSortOrder } from "@/lib/form-errors";
import { authorSchema, type AuthorInput } from "@/lib/validations/author";

export type ParsedAuthorForm = { ok: true; data: AuthorInput } | { ok: false; error: string };

const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");

export function parseAuthorForm(fd: FormData): ParsedAuthorForm {
  const sortOrder = parseSortOrder(str(fd, "sortOrder"), 100);
  if (sortOrder === null) return { ok: false, error: "Ordem: use um número inteiro (0, 1, 2…)." };

  const parsed = authorSchema.safeParse({
    name: str(fd, "name"),
    bio: str(fd, "bio"),
    photo: str(fd, "photo"),
    featured: fd.get("featured") === "on",
    sortOrder,
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: firstIssueMessage(parsed.error, { name: "Nome", bio: "Biografia", photo: "Foto", sortOrder: "Ordem" }),
    };
  }
  return { ok: true, data: parsed.data };
}
