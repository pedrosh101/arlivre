"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { parseBookForm } from "@/lib/book-form";
import { requireAdmin } from "@/server/auth/session";
import {
  BookAdminError,
  createBook,
  deleteBook,
  setBookPublished,
  setBookSoldOut,
  updateBook,
} from "@/server/services/book-admin";

export type BookFormState = { error?: string };

/** O site público guarda páginas por 1 hora; ao salvar, forçamos a atualização na hora. */
function refreshSite() {
  revalidatePath("/", "layout");
}

const toId = (v: FormDataEntryValue | null): number | null => {
  const n = typeof v === "string" && /^\d{1,9}$/.test(v) ? Number(v) : null;
  return n && n > 0 ? n : null;
};

export async function saveBookAction(_prev: BookFormState, formData: FormData): Promise<BookFormState> {
  await requireAdmin(); // toda ação do painel confere o login de novo

  const parsed = parseBookForm(formData);
  if (!parsed.ok) return { error: parsed.error };

  const rawId = formData.get("id");
  const id = rawId ? toId(rawId) : null;
  if (rawId && !id) return { error: "Livro inválido." };

  try {
    if (id) await updateBook(id, parsed.data);
    else await createBook(parsed.data);
  } catch (e) {
    if (e instanceof BookAdminError) return { error: e.message };
    console.error("[livros] erro ao salvar");
    return { error: "Não foi possível salvar. Tente de novo." };
  }
  refreshSite();
  redirect(`/admin/livros?aviso=${id ? "salvo" : "criado"}`);
}

export async function togglePublishedAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = toId(formData.get("id"));
  if (!id) return;
  await setBookPublished(id, formData.get("to") === "1");
  refreshSite();
  redirect("/admin/livros");
}

export async function toggleSoldOutAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = toId(formData.get("id"));
  if (!id) return;
  await setBookSoldOut(id, formData.get("to") === "1");
  refreshSite();
  redirect("/admin/livros");
}

export async function deleteBookAction(formData: FormData): Promise<void> {
  await requireAdmin();
  const id = toId(formData.get("id"));
  if (!id) return;
  await deleteBook(id);
  refreshSite();
  redirect("/admin/livros?aviso=excluido");
}
