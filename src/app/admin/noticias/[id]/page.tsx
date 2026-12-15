import { notFound } from "next/navigation";
import { toDateInput } from "@/lib/article-form";
import { articleSectionSchema } from "@/lib/validations/article";
import { requireAdmin } from "@/server/auth/session";
import { getArticleForAdmin } from "@/server/services/article-admin";
import { parseId } from "@/server/services/ids";
import { z } from "zod";
import ArticleForm from "../article-form";

export const metadata = { title: "Editar notícia · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

export default async function EditArticlePage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const articleId = parseId(id);
  const a = articleId === null ? null : await getArticleForAdmin(articleId);
  if (!a) notFound();

  // As seções vêm de uma coluna JSON: o que estiver fora do formato é ignorado, não derruba a tela.
  const parsed = z.array(articleSectionSchema).safeParse(a.sections);
  const sections = parsed.success
    ? parsed.data.map((s) => ({ texto: s.texto, img: s.img ?? "", legenda: s.legenda ?? "" }))
    : [];

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Editar notícia</h1>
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
