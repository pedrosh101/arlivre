import { firstIssueMessage, parseSortOrder } from "@/lib/form-errors";
import { collectionFormSchema, type CollectionFormInput } from "@/lib/validations/collection";

export type ParsedCollectionForm = { ok: true; data: CollectionFormInput } | { ok: false; error: string };

const str = (fd: FormData, k: string) => (typeof fd.get(k) === "string" ? (fd.get(k) as string) : "");

export function parseCollectionForm(fd: FormData): ParsedCollectionForm {
  const sortOrder = parseSortOrder(str(fd, "sortOrder"), 0);
  if (sortOrder === null) return { ok: false, error: "Ordem: use um número inteiro (0, 1, 2…)." };

  const parsed = collectionFormSchema.safeParse({
    title: str(fd, "title"),
    description: str(fd, "description"),
    sortOrder,
    menuLabel: str(fd, "menuLabel"),
    inMenu: fd.get("inMenu") === "on",
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: firstIssueMessage(parsed.error, {
        title: "Título",
        description: "Descrição",
        sortOrder: "Ordem",
        menuLabel: "Texto no menu",
      }),
    };
  }
  return { ok: true, data: parsed.data };
}
