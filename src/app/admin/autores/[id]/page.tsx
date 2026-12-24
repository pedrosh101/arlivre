import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/session";
import { getAuthorForAdmin } from "@/server/services/author-admin";
import { parseId } from "@/server/services/ids";
import AuthorForm from "../author-form";

export const metadata = { title: "Editar autor · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

export default async function EditAuthorPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const authorId = parseId(id);
  const author = authorId === null ? null : await getAuthorForAdmin(authorId);
  if (!author) notFound();

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Editar autor</h1>
      <AuthorForm
        initial={{
          id: author.id,
          name: author.name,
          bio: author.bio ?? "",
          photo: author.photo ?? "",
          featured: author.featured,
          sortOrder: String(author.sortOrder),
        }}
      />
    </div>
  );
}
