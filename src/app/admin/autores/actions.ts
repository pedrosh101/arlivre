"use server";

import { redirect } from "next/navigation";
import { parseAuthorForm } from "@/lib/author-form";
import { requireAdmin } from "@/server/auth/session";
import { AdminError } from "@/server/services/admin-error";
import { createAuthor, deleteAuthor, updateAuthor } from "@/server/services/author-admin";
import { type FormState, refreshSite, toId } from "../_actions";

export async function saveAuthorAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin(); // toda ação do painel confere o login de novo
  const parsed = parseAuthorForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  const rawId = formData.get("id");
  const id = rawId ? toId(rawId) : null;
  if (rawId && !id) return { error: "Autor inválido." };

  try {
    if (id) await updateAuthor(id, parsed.data);
    else await createAuthor(parsed.data);
  } catch (e) {
    if (e instanceof AdminError) return { error: e.message };
    console.error("[autores] erro ao salvar");
    return { error: "Não foi possível salvar. Tente de novo." };
  }
  refreshSite();
  redirect(`/admin/autores?aviso=${id ? "salvo" : "criado"}`);
}

export async function deleteAuthorAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = toId(formData.get("id"));
  if (!id) return;
  try {
    await deleteAuthor(id);
  } catch (e) {
    if (e instanceof AdminError) redirect(`/admin/autores?erro=em-uso&ref=${id}`);
    throw e;
  }
  refreshSite();
  redirect("/admin/autores?aviso=excluido");
}
