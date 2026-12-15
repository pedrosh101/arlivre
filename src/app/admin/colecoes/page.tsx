import Link from "next/link";
import { asErrorCode, collectionInUseMessage } from "@/lib/admin-messages";
import { requireAdmin } from "@/server/auth/session";
import { listCollectionsForAdmin } from "@/server/services/collection-admin";
import ConfirmDeleteButton from "../confirm-delete-button";
import Notice from "../notice";
import { smallBtn } from "../ui";
import { deleteCollectionAction } from "./actions";

export const metadata = { title: "Coleções · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

const AVISOS: Record<string, string> = {
  criado: "Coleção cadastrada e já atualizada no site (inclusive no menu).",
  salvo: "Alterações salvas e já atualizadas no site.",
  excluido: "Coleção excluída.",
};

export default async function CollectionsPage({
  searchParams,
}: {
  searchParams: Promise<{ aviso?: string; erro?: string; ref?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const collections = await listCollectionsForAdmin();

  let error: string | null = null;
  if (asErrorCode(sp.erro) === "em-uso") {
    const c = collections.find((x) => String(x.id) === sp.ref);
    error = c && c._count.books > 0 ? collectionInUseMessage(c.title, c._count.books) : "Não foi possível excluir a coleção agora. Tente de novo.";
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Coleções</h1>
        <Link href="/admin/colecoes/novo" className="rounded-sm bg-clr1 px-4 py-2 text-black shadow-md hover:bg-pink-400">
          Cadastrar coleção
        </Link>
      </div>

      {sp.aviso && AVISOS[sp.aviso] && <Notice kind="ok">{AVISOS[sp.aviso]}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {collections.length === 0 && <p className="text-white/70">Nenhuma coleção cadastrada ainda.</p>}

      <ul className="space-y-3">
        {collections.map((c) => (
          <li key={c.id} className="flex flex-wrap gap-4 rounded-sm border border-white/10 bg-white/5 p-3">
            <div className="min-w-48 flex-1 space-y-1">
              <p className="font-semibold">{c.title}</p>
              <p className="text-xs text-white/50">/colecoes/{c.slug}</p>
              <p className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-sm bg-white/15 px-2 py-0.5">
                  {c._count.books} {c._count.books === 1 ? "livro" : "livros"}
                </span>
                {c.inMenu ? (
                  <span className="rounded-sm bg-clr1/80 px-2 py-0.5 text-black">
                    No menu (ordem {c.sortOrder}): {c.menuLabel || c.title}
                  </span>
                ) : (
                  <span className="rounded-sm bg-white/15 px-2 py-0.5">Fora do menu</span>
                )}
              </p>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <Link href={`/admin/colecoes/${c.id}`} className={smallBtn}>Editar</Link>
              <a href={`/colecoes/${c.slug}`} target="_blank" rel="noopener noreferrer" className={smallBtn}>Ver no site</a>
              {c._count.books === 0 ? (
                <ConfirmDeleteButton
                  action={deleteCollectionAction}
                  id={c.id}
                  confirmText={`Excluir a coleção "${c.title}" de vez? Não dá para desfazer.`}
                />
              ) : (
                <span className="text-xs text-white/50">Tem livros: não pode excluir</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
