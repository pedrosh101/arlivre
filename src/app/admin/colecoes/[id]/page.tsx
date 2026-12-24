import { notFound } from "next/navigation";
import { requireAdmin } from "@/server/auth/session";
import { getCollectionForAdmin } from "@/server/services/collection-admin";
import { parseId } from "@/server/services/ids";
import CollectionForm from "../collection-form";

export const metadata = { title: "Editar coleção · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

export default async function EditCollectionPage({ params }: { params: Promise<{ id: string }> }) {
  await requireAdmin();
  const { id } = await params;
  const collectionId = parseId(id);
  const c = collectionId === null ? null : await getCollectionForAdmin(collectionId);
  if (!c) notFound();

  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Editar coleção</h1>
      <CollectionForm
        slug={c.slug}
        initial={{
          id: c.id,
          title: c.title,
          description: c.description,
          sortOrder: String(c.sortOrder),
          inMenu: c.inMenu,
          menuLabel: c.menuLabel ?? "",
        }}
      />
    </div>
  );
}
