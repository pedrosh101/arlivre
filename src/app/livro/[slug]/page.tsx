import Image from "next/image";
import { notFound } from "next/navigation";
import Card from "@/app/components/card";
import { CONTAINER } from "@/app/components/backdrop";
import { getPublishedBook, listPublishedBookSlugs, listPublishedBooksByCollection } from "@/server/services/books";
import { ItalicizedText } from "@/app/components/italicized-text";

import Link from "next/link";

export const revalidate = 3600;

// Pré-gera no build as páginas que já existem; as criadas depois são geradas
// na primeira visita (dynamicParams) e ficam em cache.
export async function generateStaticParams() {
  const slugs = await listPublishedBookSlugs();
  return slugs.map((slug) => ({ slug }));
}

const ITALIC_TERMS = ["exemplos", "exemplo", "poeticidade", "exemplaridade"];

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }) {
  const livro = await getPublishedBook((await params).slug);
  return { title: livro?.title };
}

const Livro = async ({ params }: { params: Promise<{ slug: string }> }) => {
  const { slug } = await params;

  const livro = await getPublishedBook(slug);
  if (!livro) notFound();

  const relacionados = (await listPublishedBooksByCollection(livro.categorylink))
    .filter((l) => l.id !== livro.id)
    .reverse()
    .slice(0, 4);
  const detalhes = [
    ["Ano", livro.ano],
    ["Páginas", livro.pag],
  ].filter(([, valor]) => valor);
  const botao = "rounded-full px-6 py-3 text-sm font-bold transition-colors";

  return (
    <div className="w-full flex-1 bg-clr3 text-white">
      <div className={`${CONTAINER} py-10`}>
        <div className="grid gap-10 md:grid-cols-[2fr_3fr] lg:gap-20">
          <div className="relative mx-auto aspect-[2/3] w-full max-w-sm self-start">
            <Image src={livro.img} alt={`Capa de ${livro.title}`} fill priority sizes="(max-width: 768px) 100vw, 40vw" className="object-contain drop-shadow-2xl" />
          </div>
          <div>
            <Link href={`/colecoes/${livro.categorylink}`} className="text-sm text-lime-400 underline-offset-4 hover:underline">
              {livro.category}
            </Link>
            <h1 className="mt-2 text-3xl font-bold leading-tight lg:text-5xl">
              <ItalicizedText text={livro.title} terms={ITALIC_TERMS} />
            </h1>
            <p className="mt-3 text-lg text-white/80">{livro.author}</p>
            {livro.price && <p className="mt-6 text-3xl font-bold">{livro.price}</p>}
            <div className="mt-6 flex flex-wrap gap-3">
              {livro.buy && (
                <a href={livro.buy} target="_blank" rel="noopener noreferrer" className={`${botao} bg-lime-400 text-black hover:bg-lime-300`}>
                  Comprar
                </a>
              )}
              {livro.whats && (
                <a href={livro.whats} target="_blank" rel="noopener noreferrer" className={`${botao} border border-clr2 hover:bg-clr2 hover:text-black`}>
                  Adquirir via WhatsApp
                </a>
              )}
            </div>
            <p className="mt-10 max-w-prose whitespace-pre-line leading-relaxed text-white/90">
              <ItalicizedText text={livro.description} terms={ITALIC_TERMS} />
            </p>
            <dl className="mt-8 flex gap-12 border-t border-white/15 pt-5">
              {detalhes.map(([rotulo, valor]) => (
                <div key={rotulo}>
                  <dt className="text-sm text-white/60">{rotulo}</dt>
                  <dd className="font-bold">{valor}</dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
        {relacionados.length > 0 && (
          <section className="mt-20">
            <h2 className="mb-5 border-b border-lime-400/30 pb-2 text-xl font-bold text-lime-400">Mais desta coleção</h2>
            <div className="grid grid-cols-2 gap-4 sm:gap-8 lg:grid-cols-4">
              {relacionados.map((l) => (
                <Card key={l.id} href={`/livro/${l.slug}`} img={l.img} title={l.title} price={l.price} action="Ver livro" />
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
};

export default Livro;
