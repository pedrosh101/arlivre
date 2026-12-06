"use server";

import { redirect } from "next/navigation";
import { changePasswordSchema } from "@/lib/validations/auth";
import { changePassword } from "@/server/auth/credentials";
import { requireAdmin } from "@/server/auth/session";

export type PasswordFormState = { error?: string };

export async function changePasswordAction(
  _prev: PasswordFormState,
  formData: FormData,
): Promise<PasswordFormState> {
  const user = await requireAdmin(); // toda ação do painel confere o login de novo

  const parsed = changePasswordSchema.safeParse({
    currentPassword: formData.get("currentPassword"),
    newPassword: formData.get("newPassword"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { error: parsed.error.issues[0].message };

  const result = await changePassword(user.id, parsed.data.currentPassword, parsed.data.newPassword);
  if (!result.ok) return { error: result.error };

  // A troca derruba as sessões abertas (inclusive esta): é preciso entrar de novo.
  redirect("/login?senha=alterada");
}
