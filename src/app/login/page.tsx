import { redirect } from "next/navigation";
import { getAdmin } from "@/server/auth/session";
import LoginForm from "./login-form";

export const metadata = {
  title: "Entrar · Ar Livre",
  robots: { index: false, follow: false },
};

type Props = { searchParams: Promise<{ callbackUrl?: string; senha?: string }> };

/**
 * Para onde voltar depois de entrar. Só o CAMINHO da URL é aproveitado (nunca o
 * domínio) e só se for dentro de /admin: não há como ser levado a outro site.
 */
function safeDestination(callbackUrl?: string): string {
  if (!callbackUrl) return "/admin";
  try {
    const url = new URL(callbackUrl, "http://x.invalid");
    if (/^\/admin(\/|$)/.test(url.pathname)) return url.pathname + url.search;
  } catch {}
  return "/admin";
}

export default async function LoginPage({ searchParams }: Props) {
  if (await getAdmin()) redirect("/admin");

  const { callbackUrl, senha } = await searchParams;
  return (
    <div className="flex min-h-screen w-full items-start justify-center bg-clr3 px-4 py-16 text-white">
      <div className="w-full max-w-sm space-y-6">
        <h1 className="text-3xl">Entrar</h1>
        {senha === "alterada" && (
          <p role="status" className="rounded-sm border border-white/20 bg-white/10 p-3 text-sm">
            Senha alterada. Entre novamente com a nova senha.
          </p>
        )}
        <LoginForm destination={safeDestination(callbackUrl)} />
      </div>
    </div>
  );
}
