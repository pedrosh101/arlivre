import Link from "next/link";
import { formatAuthors, formatPrice } from "@/lib/format";
import { requireAdmin } from "@/server/auth/session";
import { thumbUrl } from "@/server/images/cloudinary";
import { listBooksForAdmin } from "@/server/services/book-admin";
import { togglePublishedAction, toggleSoldOutAction } from "./actions";
import DeleteBookButton from "./delete-book-button";

export const metadata = { title: "Livros · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

const AVISOS: Record<string, string> = {
  criado: "Livro cadastrado e já atualizado no site.",
  salvo: "Alterações salvas e já atualizadas no site.",
  excluido: "Livro excluído.",
};

const smallBtn = "rounded-sm border border-white/30 px-2 py-1 text-xs hover:border-clr1 hover:text-clr1";

/** Capas do Cloudinary viram miniaturas leves; caminhos locais (/img/...) ficam como estão. */
const thumb = (url: string) => (url.startsWith("https://res.cloudinary.com/") ? thumbUrl(url, 160) : url);

export default async function BooksPage({ searchParams }: { searchParams: Promise<{ aviso?: string }> }) {
  await requireAdmin();
  const { aviso } = await searchParams;
  const books = await listBooksForAdmin();

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-3xl">Livros</h1>
        <Link href="/admin/livros/novo" className="rounded-sm bg-clr1 px-4 py-2 text-black shadow-md hover:bg-pink-400">
          Cadastrar livro
        </Link>
      </div>

      {aviso && AVISOS[aviso] && (
        <p role="status" className="rounded-sm border border-white/20 bg-white/10 px-3 py-2 text-sm">
          {AVISOS[aviso]}
        </p>
      )}

      {books.length === 0 && <p className="text-white/70">Nenhum livro cadastrado ainda.</p>}

      <ul className="space-y-3">
        {books.map((b) => (
          <li key={b.id} className="flex flex-wrap gap-4 rounded-sm border border-white/10 bg-white/5 p-3">
            {/* eslint-disable-next-line @next/next/no-img-element -- miniatura no painel */}
            <img src={thumb(b.coverImage)} alt="" loading="lazy" className="h-28 w-20 object-contain" />
            <div className="min-w-48 flex-1 space-y-1">
              <p className="font-semibold">{b.title}</p>
              <p className="text-sm text-white/70">{formatAuthors(b.authors) || "Sem autor"}</p>
              <p className="text-xs text-white/50">
                {b.collection.title} · {b.year}
                {b.priceCents != null && ` · ${formatPrice(b.priceCents)}`}
              </p>
              <p className="flex gap-2 text-xs">
                {!b.published && <span className="rounded-sm bg-white/15 px-2 py-0.5">Escondido</span>}
                {b.soldOut && <span className="rounded-sm bg-clr1/80 px-2 py-0.5 text-black">Esgotado</span>}
              </p>
            </div>
            <div className="flex flex-wrap items-start gap-2">
              <Link href={`/admin/livros/${b.id}`} className={smallBtn}>Editar</Link>
              {b.published && (
                <a href={`/livro/${b.slug}`} target="_blank" rel="noopener noreferrer" className={smallBtn}>
                  Ver no site
                </a>
              )}
              <form action={togglePublishedAction}>
                <input type="hidden" name="id" value={b.id} />
                <input type="hidden" name="to" value={b.published ? "0" : "1"} />
                <button type="submit" className={smallBtn}>{b.published ? "Esconder" : "Mostrar"}</button>
              </form>
              <form action={toggleSoldOutAction}>
                <input type="hidden" name="id" value={b.id} />
                <input type="hidden" name="to" value={b.soldOut ? "0" : "1"} />
                <button type="submit" className={smallBtn}>{b.soldOut ? "Marcar disponível" : "Marcar esgotado"}</button>
              </form>
              <DeleteBookButton id={b.id} title={b.title} />
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
