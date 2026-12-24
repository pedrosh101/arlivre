import { requireAdmin } from "@/server/auth/session";
import { listAuthorOptions, listCollectionOptions } from "@/server/services/book-admin";
import BookForm from "../book-form";

export const metadata = { title: "Cadastrar livro · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

export default async function NewBookPage() {
  await requireAdmin();
  const [collections, authors] = await Promise.all([listCollectionOptions(), listAuthorOptions()]);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Cadastrar livro</h1>
      <BookForm
        collections={collections}
        authors={authors}
        initial={{
          title: "",
          description: "",
          year: String(new Date().getFullYear()),
          pages: "",
          price: "",
          coverImage: "",
          buyUrl: "",
          whatsappUrl: "",
          collectionId: "",
          soldOut: false,
          published: true,
          authors: [{ authorId: "", role: "AUTHOR" }],
        }}
      />
    </div>
  );
}
