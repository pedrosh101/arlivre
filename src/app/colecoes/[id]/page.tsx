import Image from "next/image";
import Link from "next/link";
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

const Colecoes = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const colecao = await getCollectionBySlug(id);
  if (!colecao) notFound();
  const correspondentes = await listPublishedBooksByCollection(id);

  return (
    <>
      <main className="flex w-full min-h-screen text-white bg-clr3 justify-center">
        <div className="flex flex-col sm:w-3/5 sm:my-16 my-10 px-4 sm:px-0">
          {colecao && (
            <>
              <h1 className="text-5xl font-tt">{colecao.title}</h1>
              <div className="bg-clr2 p-px my-8 w-1/2"></div>
              <p className="font-light text-base tracking-wide">
                {colecao.texto}
              </p>
              <div className="grid grid-cols-1 sm:grid-cols-3 mt-12 gap-8">
                {correspondentes.map((project) => (
                  <div
                    key={project.id}
                    className="relative h-72 sm:mt-0 mr-4 mb-4"
                  >
                    <Link href={`/livro/${project.slug}`}>
                      <Image
                        src={project.img}
                        alt={`Image ${project.id}`}
                        fill
                        sizes="(max-width: 768px) 50vw, 25vw"
                        className="object-contain transition-opacity duration-700"
                      />
                    </Link>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </main>
    </>
  );
};

export default Colecoes;
