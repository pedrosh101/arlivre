import { revalidatePath } from "next/cache";

/** O site público guarda páginas por 1 hora; ao salvar, forçamos a atualização na hora. */
export function refreshSite() {
  revalidatePath("/", "layout");
}

/** "12" => 12; qualquer outra coisa => null. */
export const toId = (v: FormDataEntryValue | null): number | null => {
  const n = typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null;
  return n && n > 0 ? n : null;
};

export type FormState = { error?: string };
