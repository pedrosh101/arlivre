import Link from "next/link";
import { asErrorCode } from "@/lib/admin-messages";
import { authorInUseMessage } from "@/lib/admin-messages";
import { requireAdmin } from "@/server/auth/session";
import { thumbUrl } from "@/server/images/cloudinary";
import { listAuthorsForAdmin } from "@/server/services/author-admin";
import ConfirmDeleteButton from "../confirm-delete-button";
import Notice from "../notice";
import { smallBtn } from "../ui";
import { deleteAuthorAction } from "./actions";

export const metadata = { title: "Autores · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

const AVISOS: Record<string, string> = {
  criado: "Autor cadastrado e já atualizado no site.",
  salvo: "Alterações salvas e já atualizadas no site.",
  excluido: "Autor excluído.",
};

const thumb = (url: string) => (url.startsWith("https://res.cloudinary.com/") ? thumbUrl(url, 120) : url);

export default async function AuthorsPage({
  searchParams,
}: {
  searchParams: Promise<{ aviso?: string; erro?: string; ref?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const authors = await listAuthorsForAdmin();

  let error: string | null = null;
  if (asErrorCode(sp.erro) === "em-uso") {
    const a = authors.find((x) => String(x.id) === sp.ref);
    error = a && a._count.books > 0 ? authorInUseMessage(a.name, a._count.books) : "Não foi possível excluir o autor agora. Tente de novo.";
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Autores</h1>
        <Link href="/admin/autores/novo" className="rounded-sm bg-clr1 px-4 py-2 text-black shadow-md hover:bg-pink-400">
          Cadastrar autor
        </Link>
      </div>

      {sp.aviso && AVISOS[sp.aviso] && <Notice kind="ok">{AVISOS[sp.aviso]}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {authors.length === 0 && <p className="text-white/70">Nenhum autor cadastrado ainda.</p>}

      <ul className="space-y-3">
        {authors.map((a) => (
          <li key={a.id} className="flex flex-wrap gap-4 rounded-sm border border-white/10 bg-white/5 p-3">
            {a.photo ? (
              // eslint-disable-next-line @next/next/no-img-element -- miniatura no painel
              <img src={thumb(a.photo)} alt="" loading="lazy" className="h-20 w-20 rounded-sm object-cover" />
            ) : (
              <div className="h-20 w-20 rounded-sm bg-white/10" aria-hidden />
            )}
            <div className="min-w-48 flex-1 space-y-1">
              <p className="font-semibold">{a.name}</p>
              <p className="flex flex-wrap gap-2 text-xs">
                {a.featured && <span className="rounded-sm bg-clr1/80 px-2 py-0.5 text-black">Na página Autores (ordem {a.sortOrder})</span>}
                <span className="rounded-sm bg-white/15 px-2 py-0.5">
                  {a._count.books} {a._count.books === 1 ? "livro" : "livros"}
                </span>
              </p>
              {a.bio && <p className="line-clamp-2 text-sm text-white/60">{a.bio}</p>}
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <Link href={`/admin/autores/${a.id}`} className={smallBtn}>Editar</Link>
              {a._count.books === 0 ? (
                <ConfirmDeleteButton
                  action={deleteAuthorAction}
                  id={a.id}
                  confirmText={`Excluir o autor "${a.name}" de vez? Não dá para desfazer.`}
                />
              ) : (
                <span className="text-xs text-white/50">Em uso: não pode excluir</span>
              )}
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
