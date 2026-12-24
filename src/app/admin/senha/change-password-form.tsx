"use client";

import { useActionState } from "react";
import { changePasswordAction, type PasswordFormState } from "./actions";

const inputClass =
  "w-full rounded-sm border border-white/20 bg-white/10 px-3 py-2 text-white focus:border-clr1 focus:outline-none";

export default function ChangePasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<PasswordFormState, FormData>(changePasswordAction, {});

  return (
    <form action={action} className="max-w-sm space-y-4">
      {/* Campo de usuário fora da vista (sr-only), não "display:none": o gerenciador de senhas
          do navegador precisa dele para saber a qual conta a senha nova pertence, e o Chrome
          para de reclamar no console. A action ignora este campo. */}
      <input
        type="text"
        name="username"
        value={email}
        autoComplete="username"
        readOnly
        tabIndex={-1}
        aria-hidden="true"
        className="sr-only"
      />
      <div className="space-y-1">
        <label htmlFor="currentPassword" className="text-sm text-clr2">Senha atual</label>
        <input id="currentPassword" name="currentPassword" type="password" autoComplete="current-password" required className={inputClass} />
      </div>
      <div className="space-y-1">
        <label htmlFor="newPassword" className="text-sm text-clr2">Nova senha (mínimo de 12 caracteres)</label>
        <input id="newPassword" name="newPassword" type="password" autoComplete="new-password" minLength={12} required className={inputClass} />
      </div>
      <div className="space-y-1">
        <label htmlFor="confirmPassword" className="text-sm text-clr2">Repita a nova senha</label>
        <input id="confirmPassword" name="confirmPassword" type="password" autoComplete="new-password" required className={inputClass} />
      </div>
      {state.error && (
        <p role="alert" className="text-sm text-clr1">{state.error}</p>
      )}
      <button
        type="submit"
        disabled={pending}
        className="rounded-sm bg-clr1 px-4 py-2 text-black shadow-md hover:bg-pink-400 disabled:opacity-60"
      >
        {pending ? "Salvando…" : "Alterar senha"}
      </button>
    </form>
  );
}
