import Card from "./components/card";
import News from "./components/news";
import { listPublishedArticles } from "@/server/services/articles";
import { listPublishedBooks } from "@/server/services/books";

// Páginas são geradas uma vez e atualizadas a cada hora; o painel (etapas 5-6)
// vai forçar a atualização imediata ao salvar.
export const revalidate = 3600;

export default async function Home() {
  const [livros, noticias] = await Promise.all([
    listPublishedBooks(),
    listPublishedArticles(),
  ]);

  return (
    <div
      className="flex flex-col sm:flex-row w-full sm:p-4 px-3 pt-4 sm:space-x-4 bg-cover bg-no-repeat bg-top"
      style={{
        backgroundImage:
          "url('https://upload.wikimedia.org/wikipedia/commons/7/7b/Bos_met_kreupelhout_-_s0066V1962_-_Van_Gogh_Museum.jpg')",
      }}
    >
      {/* Notícias  */}
      <div className="order-1 sm:order-2 flex flex-col justify-center h-fit sm:w-2/6 rounded-md md:bg-slate-100/20 bg-slate-100/40 mb-4 sm:mb-0 gap-6 pl-8">
        <h1 className="block lg:hidden text-2xl text-black rounded-md p-2 w-fit">
          Notícias
        </h1>
        {noticias.map((noticia) => (
          <News key={noticia.id} new={noticia}></News>
        ))}
      </div>

      {/* Livros */}
      <div className=" grid sm:grid-cols-3 grid-cols-1 sm:w-4/6 rounded-md md:bg-slate-100/20 bg-slate-100/40 mb-4 sm:mb-0 auto-rows-min gap-6">
        <h1 className="block lg:hidden text-2xl text-black rounded-md p-2 w-fit">
          Livros
        </h1>
        {livros.map((livro) => (
          <Card key={livro.id} project={livro} />
        ))}
      </div>
    </div>
  );
}
