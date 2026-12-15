import { requireAdmin } from "@/server/auth/session";
import { nextCollectionOrder } from "@/server/services/collection-admin";
import CollectionForm from "../collection-form";

export const metadata = { title: "Cadastrar coleção · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

export default async function NewCollectionPage() {
  await requireAdmin();
  const order = await nextCollectionOrder();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Cadastrar coleção</h1>
      <CollectionForm initial={{ title: "", description: "", sortOrder: String(order), inMenu: true, menuLabel: "" }} />
    </div>
  );
}
