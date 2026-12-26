import { listPublishedArticles } from "@/server/services/articles";
import News from "../components/news";

// Páginas são geradas uma vez e atualizadas a cada hora; o painel (etapas 5-6)
// vai forçar a atualização imediata ao salvar.
export const metadata = { title: "Revista Ar Livre" };

export const revalidate = 3600;

const Revista = async () => {
  const noticias = await listPublishedArticles({ magazineOnly: true });

  return (
    <>
      <main className="flex flex-col w-full text-white bg-clr3 text-center min-h-screen">
        <div className="flex flex-col sm:my-16 my-10 space-y-8 p-4 items-center">
          <h1 className="lg:text-5xl text-3xl my-2">Revista Ar Livre</h1>
          <div className="flex flex-col justify-center h-fit sm:w-2/6 bg-slate-100/20 mb-4 sm:mb-0">
            {noticias.map((noticia) => (
              <News key={noticia.id} new={noticia}></News>
            ))}
          </div>
        </div>
      </main>
    </>
  );
};

export default Revista;

