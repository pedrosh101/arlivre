import { z } from "zod";

/** O bcrypt só considera os primeiros 72 bytes da senha: acima disso, recusamos. */
const within72Bytes = (v: string) => new TextEncoder().encode(v).length <= 72;

export const newPasswordSchema = z
  .string()
  .min(12, "A senha precisa ter pelo menos 12 caracteres")
  .refine(within72Bytes, "A senha é longa demais (máximo de 72 caracteres)");

export const emailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email("E-mail inválido"));

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Informe a senha atual").max(200),
    newPassword: newPasswordSchema,
    confirmPassword: z.string(),
  })
  .refine((d) => d.newPassword === d.confirmPassword, {
    message: "A confirmação não é igual à nova senha",
    path: ["confirmPassword"],
  })
  .refine((d) => d.newPassword !== d.currentPassword, {
    message: "A nova senha precisa ser diferente da atual",
    path: ["newPassword"],
  });

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1).max(200),
});
