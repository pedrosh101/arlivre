import { toDateInput } from "@/lib/article-form";
import { requireAdmin } from "@/server/auth/session";
import ArticleForm from "../article-form";

export const metadata = { title: "Cadastrar notícia · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

export default async function NewArticlePage() {
  await requireAdmin();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Cadastrar notícia</h1>
      <ArticleForm
        initial={{
          title: "",
          subtitle: "",
          authorName: "",
          publishedAt: toDateInput(new Date()),
          thumbnail: "",
          sections: [],
          closingText: "",
          externalUrl: "",
          inMagazine: false,
          published: true,
        }}
      />
    </div>
  );
}
