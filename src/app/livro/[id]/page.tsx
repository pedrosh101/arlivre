import Image from "next/image";
import { notFound } from "next/navigation";
import { getPublishedBook, listPublishedBookIds } from "@/server/services/books";
import { parseId } from "@/server/services/ids";

import Link from "next/link";

// Páginas são geradas uma vez e atualizadas a cada hora; o painel (etapas 5-6)
// vai forçar a atualização imediata ao salvar.
export const revalidate = 3600;

// Pré-gera no build as páginas que já existem; as criadas depois são geradas
// na primeira visita (dynamicParams) e ficam em cache.
export async function generateStaticParams() {
  const ids = await listPublishedBookIds();
  return ids.map((id) => ({ id: String(id) }));
}

const italicizeWords = (text: string) => {
  return text
    .replace(/exemplo(s)?/gi, "<em>$&</em>")
    .replace(/poeticidade/gi, "<em>$&</em>")
    .replace(/exemplaridade/gi, "<em>$&</em>");
};

const Livro = async ({ params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  const bookId = parseId(id);
  const livro = bookId === null ? null : await getPublishedBook(bookId);
  if (!livro) notFound();

  return (
    <>
      <main className="flex w-full min-h-screen text-white bg-clr3 justify-center">
        <div className="flex flex-col sm:w-3/5 sm:my-16 my-10 px-4">
          <div className="flex sm:flex-row flex-col h-5/6 sm:space-x-24">
            {/* left */}
            <div className="flex sm:w-2/5 sm:h-full h-72 sm:mb-0 mb-8">
              <div className="relative w-96">
                <Image
                  src={livro.img}
                  alt="img"
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-contain sm:object-top"
                />
              </div>
            </div>
            {/* right */}
            <div className="flex flex-col sm:w-3/5 space-y-4 px-4 lg:px-0">
              <h1
                className="text-4xl"
                dangerouslySetInnerHTML={{
                  __html: italicizeWords(livro?.title || ""),
                }}
              />

              <h1 className="text-base font-semibold">{livro?.author}</h1>
              <h1
                className="text-base pb-4"
                dangerouslySetInnerHTML={{
                  __html: italicizeWords(livro?.description || ""),
                }}
              />
              <div className="flex gap-4">

              {livro?.buy && livro.buy.trim() !== "" && (
                <a href={livro.buy} target="_blank">
                  <button className="bg-clr1 hover:bg-pink-400 text-black py-2 px-4 rounded-sm w-fit shadow-md">
                    Comprar
                  </button>
                </a>
              )}

              {livro.whats && (
                <a href={livro.whats} target="_blank">
                  <button className="bg-clr1 hover:bg-pink-400 text-black py-2 px-4 rounded-sm w-fit shadow-md">
                    Adquirir via WhatsApp
                  </button>
                </a>
              )}
              </div>
            </div>
          </div>
          {/* info */}
          <div className="h-0.5 w-full bg-clr2 sm:block hidden mt-12" />
          <div className="flex sm:flex-row flex-col w-full justify-between sm:text-center sm:py-12 py-8 space-y-2 sm:space-y-0 px-4 lg:px-0">
            <div>
              <h1 className="font-semibold text-clr2">Coleção</h1>
              <Link
                href={{
                  pathname: `../colecoes/${livro?.categorylink}`,
                }}
              >
                <h1 className="w-fit">{livro?.category}</h1>
              </Link>
            </div>
            <div>
              <h1 className="font-semibold text-clr2">Ano</h1>
              <h1>{livro?.ano}</h1>
            </div>
            <div>
              <h1 className="font-semibold text-clr2">Preço</h1>
              <h1>{livro?.price}</h1>
            </div>
            <div>
              <h1 className="font-semibold text-clr2">Nº de páginas</h1>
              <h1>{livro?.pag}</h1>
            </div>
          </div>
          <div className="h-0.5 w-full bg-clr2 sm:block hidden" />
        </div>
      </main>
    </>
  );
};

export default Livro;
