import { notFound } from "next/navigation";
import { readStoredSections, toDateInput } from "@/lib/article-form";
import { requireAdmin } from "@/server/auth/session";
import { getArticleForAdmin } from "@/server/services/article-admin";
import { parseId } from "@/server/services/ids";
import ArticleForm from "../article-form";

export const metadata = { title: "Editar notícia · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const articleId = parseId(id);
  const a = articleId === null ? null : await getArticleForAdmin(articleId);
  if (!a) notFound();

  // As seções vêm de uma coluna JSON. Lemos uma por uma: as válidas aparecem e as quebradas
  // são contadas para avisar quem edita (salvar as removeria do banco).
  const { sections, dropped } = readStoredSections(a.sections);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Editar notícia</h1>
      {dropped > 0 && (
        <p role="alert" className="rounded-sm border border-clr1 bg-clr1/10 p-3 text-sm text-white">
          {dropped === 1
            ? "Uma seção desta notícia não pôde ser lida (está fora do formato esperado)."
            : `${dropped} seções desta notícia não puderam ser lidas (estão fora do formato esperado).`}{" "}
          <strong>Ela(s) será(ão) removida(s) quando você salvar.</strong> Se o texto é importante,
          não salve e avise quem mantém o site.
        </p>
      )}
      <ArticleForm
        slug={a.slug}
        initial={{
          id: a.id,
          title: a.title,
          subtitle: a.subtitle ?? "",
          authorName: a.authorName ?? "",
          publishedAt: toDateInput(a.publishedAt),
          thumbnail: a.thumbnail,
          sections,
          closingText: a.closingText ?? "",
          externalUrl: a.externalUrl ?? "",
          inMagazine: a.inMagazine,
          published: a.published,
        }}
      />
    </div>
  );
}
