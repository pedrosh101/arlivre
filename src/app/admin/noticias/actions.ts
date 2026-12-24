"use server";

import { redirect } from "next/navigation";
import { parseArticleForm } from "@/lib/article-form";
import { requireAdmin } from "@/server/auth/session";
import { AdminError } from "@/server/services/admin-error";
import { createArticle, deleteArticle, setArticlePublished, updateArticle } from "@/server/services/article-admin";
import { type FormState, refreshSite, toId } from "../_actions";

export async function saveArticleAction(_prev: FormState, formData: FormData): Promise<FormState> {
  await requireAdmin();
  const parsed = parseArticleForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  const rawId = formData.get("id");
  const id = rawId ? toId(rawId) : null;
  if (rawId && !id) return { error: "Notícia inválida." };

  try {
    if (id) await updateArticle(id, parsed.data);
    else await createArticle(parsed.data);
  } catch (e) {
    if (e instanceof AdminError) return { error: e.message };
    console.error("[noticias] erro ao salvar");
    return { error: "Não foi possível salvar. Tente de novo." };
  }
  refreshSite();
  redirect(`/admin/noticias?aviso=${id ? "salvo" : "criado"}`);
}

export async function toggleArticlePublishedAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = toId(formData.get("id"));
  if (!id) return;
  try {
    await setArticlePublished(id, formData.get("to") === "1");
  } catch (e) {
    if (e instanceof AdminError) redirect("/admin/noticias?erro=inexistente");
    throw e;
  }
  refreshSite();
  redirect("/admin/noticias");
}

export async function deleteArticleAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = toId(formData.get("id"));
  if (!id) return;
  await deleteArticle(id);
  refreshSite();
  redirect("/admin/noticias?aviso=excluido");
}
