import { requireAdmin } from "@/server/auth/session";
import ChangePasswordForm from "./change-password-form";

export default async function SenhaPage() {
  const user = await requireAdmin();
  return (
    <div className="space-y-6">
      <h1 className="text-3xl">Alterar senha</h1>
      <p className="text-sm text-white/70">
        Depois de trocar, você precisará entrar de novo. Uma frase longa é melhor que uma senha curta e complicada.
      </p>
      <ChangePasswordForm email={user.email} />
    </div>
  );
}
