import { z } from "zod";

/**
 * Valida as variáveis de ambiente do servidor.
 * Se algo estiver errado, o erro diz exatamente o quê.
 *
 * Variável vazia no .env (ex.: NEXTAUTH_SECRET=) conta como "não definida".
 */
const emptyAsUndefined = (v: unknown) =>
  typeof v === "string" && v.trim() === "" ? undefined : v;

const optional = <T extends z.ZodType>(schema: T) =>
  z.preprocess(emptyAsUndefined, schema.optional());

const postgresUrl = z
  .string({ error: "variável não definida (ou vazia)" })
  .refine(
    (v) => /^postgres(ql)?:\/\//.test(v),
    "deve começar com postgresql://",
  );

// cloudinary://CHAVE:SEGREDO@NOME_DA_CONTA (a "API environment variable" do painel do Cloudinary).
const cloudinaryUrl = z
  .string()
  .refine(
    (v) => /^cloudinary:\/\/[^:@/\s]+:[^:@/\s]+@[A-Za-z0-9_-]+$/.test(v),
    // Não repete o valor na mensagem: ele contém o segredo.
    "formato inválido; deve ser cloudinary://CHAVE:SEGREDO@NOME_DA_CONTA",
  );

const schema = z.object({
  DATABASE_URL: z.preprocess(
    emptyAsUndefined,
    postgresUrl,
  ),
  DIRECT_URL: optional(postgresUrl),
  // Segredo que assina o cookie de login. Gere com:
  //   node -e "console.log(require('crypto').randomBytes(32).toString('base64'))"
  NEXTAUTH_SECRET: z.preprocess(
    emptyAsUndefined,
    z
      .string({ error: "variável não definida (ou vazia)" })
      .min(32, "precisa ter pelo menos 32 caracteres"),
  ),
  // Endereço do site (http://localhost:3000 em desenvolvimento).
  NEXTAUTH_URL: optional(z.url()),
  // Credenciais do Cloudinary (imagens). Contém um SEGREDO: nunca commitar.
  // Opcional para o site público funcionar sem ela; o upload do painel exige.
  CLOUDINARY_URL: optional(cloudinaryUrl),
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
