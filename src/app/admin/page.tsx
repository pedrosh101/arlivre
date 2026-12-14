import Link from "next/link";
import { db } from "@/server/db";
import { requireAdmin } from "@/server/auth/session";

export default async function AdminHome() {
  await requireAdmin();

  const [books, hiddenBooks, authors, collections, articles] = await Promise.all([
    db.book.count({ where: { published: true } }),
    db.book.count({ where: { published: false } }),
    db.author.count(),
    db.collection.count(),
    db.article.count(),
  ]);

  const cards = [
    { label: "Livros publicados", value: books, note: hiddenBooks ? `${hiddenBooks} escondido(s)` : undefined },
    { label: "Autores", value: authors },
    { label: "Coleções", value: collections },
    { label: "Notícias", value: articles },
  ];

  return (
    <div className="space-y-8">
      <h1 className="text-3xl">Painel</h1>
      <ul className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        {cards.map((c) => (
          <li key={c.label} className="rounded-sm border border-white/10 bg-white/5 p-4">
            <p className="text-3xl">{c.value}</p>
            <p className="text-sm text-white/70">{c.label}</p>
            {c.note && <p className="text-xs text-clr1">{c.note}</p>}
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap gap-3 text-sm">
        <Link href="/admin/livros" className="rounded-sm bg-clr1 px-4 py-2 text-black shadow-md hover:bg-pink-400">
          Gerenciar livros
        </Link>
        <Link href="/admin/imagens" className="rounded-sm border border-white/30 px-4 py-2 hover:border-clr1 hover:text-clr1">
          Imagens
        </Link>
      </div>
      <p className="text-sm text-white/60">
        O cadastro e a edição de autores, coleções e notícias chegam na próxima etapa.
      </p>
    </div>
  );
}
