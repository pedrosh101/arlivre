import { requireAdmin } from "@/server/auth/session";
import AuthorForm from "../author-form";

export const metadata = { title: "Cadastrar autor · Painel · Ar Livre" };
export const dynamic = "force-dynamic";

export default async function NewAuthorPage() {
  await requireAdmin();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Cadastrar autor</h1>
      <AuthorForm initial={{ name: "", bio: "", photo: "", featured: false, sortOrder: "100" }} />
    </div>
  );
}
