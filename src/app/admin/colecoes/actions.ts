"use server";

import { redirect } from "next/navigation";
import { parseCollectionForm } from "@/lib/collection-form";
import { requireAdmin } from "@/server/auth/session";
import { AdminError } from "@/server/services/admin-error";
import { createCollection, deleteCollection, updateCollection } from "@/server/services/collection-admin";
import { type FormState, refreshSite, toId } from "../_actions";

export async function saveCollectionAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseCollectionForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  const rawId = formData.get("id");
  const id = rawId ? toId(rawId) : null;
  if (rawId && !id) return { error: "Coleção inválida." };

  try {
    if (id) await updateCollection(id, parsed.data);
    else await createCollection(parsed.data);
  } catch (e) {
    if (e instanceof AdminError) return { error: e.message };
    console.error("[colecoes] erro ao salvar");
    return { error: "Não foi possível salvar. Tente de novo." };
  }
  refreshSite();
  redirect(`/admin/colecoes?aviso=${id ? "salvo" : "criado"}`);
}

export async function deleteCollectionAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = toId(formData.get("id"));
  if (!id) return;
  try {
    await deleteCollection(id);
  } catch (e) {
    if (e instanceof AdminError) redirect(`/admin/colecoes?erro=em-uso&ref=${id}`);
    throw e;
  }
  refreshSite();
  redirect("/admin/colecoes?aviso=excluido");
}
