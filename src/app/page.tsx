import Link from "next/link";
import Backdrop, { CONTAINER } from "./components/backdrop";
import Card from "./components/card";
import { listPublishedArticles } from "@/server/services/articles";
import { listPublishedBooks } from "@/server/services/books";
import type { Project } from "../../types/index";

// Páginas são geradas uma vez e atualizadas a cada hora; o painel (etapas 5-6)
// vai forçar a atualização imediata ao salvar.
export const revalidate = 3600;

function Section({ title, more, children }: { title: string; more?: string; children: React.ReactNode }) {
  return (
    <section>
      <div className="mb-5 flex items-baseline justify-between gap-4 border-b border-lime-400/30 pb-2">
        <h2 className="text-xl font-bold text-lime-400 2xl:text-3xl">{title}</h2>
        {more && (
          <Link href={more} className="text-sm underline-offset-4 hover:underline">
            Ver todos
          </Link>
        )}
      </div>
      <div className="grid grid-cols-2 gap-4 sm:gap-8 lg:grid-cols-4 2xl:gap-12">{children}</div>
    </section>
  );
}

function bookCard(livro: Project) {
  return (
    <Card
      key={livro.id}
      href={`/livro/${livro.slug}`}
      img={livro.img}
      title={livro.title}
      price={livro.price}
      // Livro esgotado já vem com "(ESGOTADO)" no título.
      action={livro.title.endsWith("(ESGOTADO)") ? "Ver livro" : "Adquira"}
    />
  );
}

export default async function Home() {
  const [livros, noticias] = await Promise.all([
    listPublishedBooks(), // já vem do mais recente para o mais antigo
    listPublishedArticles(),
  ]);
  const virus = livros.filter((l) => l.categorylink === "virus");

  return (
    <Backdrop>
      <h1 className="sr-only">Editora Ar Livre</h1>
      <div className={`${CONTAINER} flex flex-col gap-10 py-8 2xl:gap-16 2xl:py-12`}>
        {livros.length > 0 && (
          <Section title="Lançamentos">{livros.slice(0, 4).map(bookCard)}</Section>
        )}
        {virus.length > 0 && <Section title="Série Vírus" more="/colecoes/virus">
            {virus.slice(0, 4).map(bookCard)}
          </Section>}
        {noticias.length > 0 && (
          <Section title="Revista Ar Livre">
            {noticias.map((n) => (
              <Card
                key={n.id}
                href={`/noticias/${n.slug}`}
                img={n.miniatureImg}
                title={n.title}
                action="Ler"
              />
            ))}
          </Section>
        )}
      </div>
    </Backdrop>
  );
}
