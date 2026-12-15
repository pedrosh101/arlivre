import Link from "next/link";
import { requireAdmin } from "@/server/auth/session";
import SignOutButton from "./sign-out-button";

export const metadata = {
  title: "Painel · Ar Livre",
  robots: { index: false, follow: false },
};

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const user = await requireAdmin();

  return (
    <div className="w-full min-h-screen bg-clr3 text-white">
      <div className="border-b border-white/10">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
          <nav className="flex items-center gap-5 text-sm">
            <Link href="/admin" className="font-semibold hover:text-clr1">
              Painel
            </Link>
            <Link href="/admin/livros" className="hover:text-clr1">
              Livros
            </Link>
            <Link href="/admin/autores" className="hover:text-clr1">
              Autores
            </Link>
            <Link href="/admin/colecoes" className="hover:text-clr1">
              Coleções
            </Link>
            <Link href="/admin/noticias" className="hover:text-clr1">
              Notícias
            </Link>
            <Link href="/admin/imagens" className="hover:text-clr1">
              Imagens
            </Link>
            <Link href="/admin/senha" className="hover:text-clr1">
              Alterar senha
            </Link>
          </nav>
          <div className="flex items-center gap-3 text-sm">
            <span className="text-white/70">{user.email}</span>
            <SignOutButton />
          </div>
        </div>
      </div>
      <div className="mx-auto max-w-5xl px-4 py-8">{children}</div>
    </div>
  );
}
