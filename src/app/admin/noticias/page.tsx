import Link from "next/link";
import { asErrorCode } from "@/lib/admin-messages";
import { toDateInput } from "@/lib/article-form";
import { requireAdmin } from "@/server/auth/session";
import { thumbUrl } from "@/server/images/cloudinary";
import { listArticlesForAdmin } from "@/server/services/article-admin";
import ConfirmDeleteButton from "../confirm-delete-button";
import Notice from "../notice";
import { smallBtn } from "../ui";
import { deleteArticleAction, toggleArticlePublishedAction } from "./actions";

export const metadata = { title: "Notícias · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

const AVISOS: Record<string, string> = {
  criado: "Notícia cadastrada e já atualizada no site.",
  salvo: "Alterações salvas e já atualizadas no site.",
  excluido: "Notícia excluída.",
};

const thumb = (url: string) => (url.startsWith("https://res.cloudinary.com/") ? thumbUrl(url, 160) : url);

export default async function ArticlesPage({
  searchParams,
}: {
  searchParams: Promise<{ aviso?: string; erro?: string }>;
}) {
  await requireAdmin();
  const sp = await searchParams;
  const articles = await listArticlesForAdmin();
  const error = asErrorCode(sp.erro) === "inexistente" ? "Esta notícia não existe mais." : null;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Notícias</h1>
        <Link href="/admin/noticias/novo" className="rounded-sm bg-clr1 px-4 py-2 text-black shadow-md hover:bg-pink-400">
          Cadastrar notícia
        </Link>
      </div>

      {sp.aviso && AVISOS[sp.aviso] && <Notice kind="ok">{AVISOS[sp.aviso]}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}
      {articles.length === 0 && <p className="text-white/70">Nenhuma notícia cadastrada ainda.</p>}

      <ul className="space-y-3">
        {articles.map((a) => (
          <li key={a.id} className="flex flex-wrap gap-4 rounded-sm border border-white/10 bg-white/5 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- miniatura no painel */}
            <img src={thumb(a.thumbnail)} alt="" loading="lazy" className="h-28 w-20 object-contain" />
            <div className="min-w-48 flex-1 space-y-1">
              <p className="font-semibold">{a.title}</p>
              <p className="text-xs text-white/50">{toDateInput(a.publishedAt).split("-").reverse().join("/")}</p>
              <p className="flex flex-wrap gap-2 text-xs">
                {!a.published && <span className="rounded-sm bg-white/15 px-2 py-0.5">Escondida</span>}
                {a.inMagazine && <span className="rounded-sm bg-clr1/80 px-2 py-0.5 text-black">Na Revista</span>}
              </p>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <Link href={`/admin/noticias/${a.id}`} className={smallBtn}>Editar</Link>
              {a.published && (
                <a href={`/noticias/${a.slug}`} target="_blank" rel="noopener noreferrer" className={smallBtn}>Ver no site</a>
              )}
              <form action={toggleArticlePublishedAction}>
                <input type="hidden" name="id" value={a.id} />
                <input type="hidden" name="to" value={a.published ? "0" : "1"} />
                <button type="submit" className={smallBtn}>{a.published ? "Esconder" : "Mostrar"}</button>
              </form>
              <ConfirmDeleteButton
                action={deleteArticleAction}
                id={a.id}
                confirmText={`Excluir "${a.title}" de vez? Não dá para desfazer. Para só tirar do site, use "Esconder".`}
              />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
