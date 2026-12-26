import Card from "@/app/components/card";
import Backdrop, { CONTAINER } from "@/app/components/backdrop";
import { notFound } from "next/navigation";
import { listPublishedBooksByCollection } from "@/server/services/books";
import { getCollectionBySlug, listCollectionSlugs } from "@/server/services/collections";

// Páginas são geradas uma vez e atualizadas a cada hora; o painel (etapas 5-6)
// vai forçar a atualização imediata ao salvar.
export const revalidate = 3600;

// Pré-gera no build as páginas que já existem; as criadas depois são geradas
// na primeira visita (dynamicParams) e ficam em cache.
export async function generateStaticParams() {
  const slugs = await listCollectionSlugs();
  return slugs.map((slug) => ({ id: String(slug) }));
}

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const colecao = await getCollectionBySlug((await params).id);
  return { title: colecao?.title };
}

const Colecoes = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const colecao = await getCollectionBySlug(id);
  if (!colecao) notFound();
  const correspondentes = await listPublishedBooksByCollection(id);

  return (
    <div className="w-full flex-1 bg-clr3 text-white">
      <header className="border-b border-lime-400/30">
        <Backdrop>
        <div className={`${CONTAINER} grid gap-6 py-12 lg:grid-cols-[2fr_3fr] lg:gap-16`}>
          <h1 className="text-4xl font-bold leading-tight text-lime-400 lg:text-5xl">{colecao.title}</h1>
          <p className="max-w-prose leading-relaxed text-white/85">{colecao.texto}</p>
        </div>
        </Backdrop>
      </header>
      <div className={`${CONTAINER} grid grid-cols-2 gap-4 py-10 sm:gap-8 lg:grid-cols-4`}>
        {correspondentes.map((l) => (
          <Card key={l.id} href={`/livro/${l.slug}`} img={l.img} title={l.title} price={l.price} action="Ver livro" />
        ))}
        {correspondentes.length === 0 && <p className="col-span-full">Nenhum livro publicado nesta coleção ainda.</p>}
      </div>
    </div>
  );
};

export default Colecoes;
