import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/session";
import { getBookForAdmin, listAuthorOptions, listCollectionOptions } from "@/server/services/book-admin";
import { parseId } from "@/server/services/ids";
import BookForm from "../book-form";

export const metadata = { title: "Editar livro · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

export default async function EditBookPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const bookId = parseId(id);
  const book = bookId === null ? null : await getBookForAdmin(bookId);
  if (!book) notFound();

  const [collections, authors] = await Promise.all([listCollectionOptions(), listAuthorOptions()]);

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Editar livro</h1>
      <BookForm
        slug={book.slug}
        collections={collections}
        authors={authors}
        initial={{
          id: book.id,
          title: book.title,
          description: book.description,
          year: String(book.year),
          pages: book.pages != null ? String(book.pages) : "",
          price: book.priceCents != null ? (book.priceCents / 100).toFixed(2).replace(".", ",") : "",
          coverImage: book.coverImage,
          buyUrl: book.buyUrl ?? "",
          whatsappUrl: book.whatsappUrl ?? "",
          collectionId: String(book.collectionId),
          soldOut: book.soldOut,
          published: book.published,
          authors: book.authors.map((a) => ({ authorId: String(a.authorId), role: a.role })),
        }}
      />
    </div>
  );
}
