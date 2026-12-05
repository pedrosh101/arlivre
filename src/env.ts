import { z } from "zod";

/**
 * Valida as variáveis de ambiente do servidor.
 * Se algo estiver faltando, o erro diz exatamente o quê.
 */
const postgresUrl = z
  .string({ error: "variável não definida" })
  .refine(
    (v) => /^postgres(ql)?:\/\//.test(v),
    "deve começar com postgresql://",
  );

const schema = z.object({
  DATABASE_URL: postgresUrl,
  DIRECT_URL: postgresUrl.optional(),
  // Usadas a partir da etapa 3 (login):
  NEXTAUTH_SECRET: z.string().min(32).optional(),
  NEXTAUTH_URL: z.url().optional(),
  GITHUB_ID: z.string().min(1).optional(),
  GITHUB_SECRET: z.string().min(1).optional(),
});

function parseEnv() {
  const result = schema.safeParse(process.env);
  if (!result.success) {
    const problemas = result.error.issues
      .map((i) => `  - ${i.path.join(".")}: ${i.message}`)
      .join("\n");
    throw new Error(
      `Variáveis de ambiente inválidas (confira o seu .env):\n${problemas}`,
    );
  }
  return result.data;
}

export const env = parseEnv();
