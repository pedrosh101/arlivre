/**
 * Cria o administrador do painel, ou troca a senha dele se o e-mail já existir.
 * Não há cadastro público: este é o único jeito de criar um usuário.
 *
 *   npm run admin:set-password
 *
 * Use também para "esqueci a senha" (a troca derruba as sessões abertas).
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
import { emailSchema, newPasswordSchema } from "../src/lib/validations/auth";
import { hashPassword } from "../src/server/auth/password";

const connectionString = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!connectionString) throw new Error("Defina DIRECT_URL (ou DATABASE_URL) no arquivo .env");
const db = new PrismaClient({ adapter: new PrismaPg({ connectionString }) });

// --- leitura do teclado -----------------------------------------------------
// Em terminal: a senha é digitada sem aparecer na tela. Sem terminal (entrada
// redirecionada), lê uma linha por pergunta.
let queued: string[] | null = null;

async function readAllLines(): Promise<string[]> {
  const chunks: Buffer[] = [];
  for await (const c of process.stdin) chunks.push(Buffer.from(c));
  return Buffer.concat(chunks).toString("utf8").split(/\r?\n/);
}

function readFromTerminal(hidden: boolean): Promise<string> {
  return new Promise((resolve) => {
    let buf = "";
    const done = () => {
      process.stdin.off("data", onData);
      process.stdin.setRawMode(false);
      process.stdin.pause();
    };
    const onData = (chunk: Buffer) => {
      for (const c of chunk.toString("utf8")) {
        if (c === "\u0003") {
          process.stdout.write("\n");
          process.exit(130); // Ctrl+C
        }
        if (c === "\r" || c === "\n") {
          done();
          process.stdout.write("\n");
          return resolve(buf);
        }
        if (c === "\u007f" || c === "\b") {
          if (buf.length > 0) {
            buf = buf.slice(0, -1);
            if (!hidden) process.stdout.write("\b \b");
          }
          continue;
        }
        if (c < " ") continue;
        buf += c;
        if (!hidden) process.stdout.write(c);
      }
    };
    process.stdin.setRawMode(true);
    process.stdin.resume();
    process.stdin.on("data", onData);
  });
}

async function ask(question: string, hidden = false): Promise<string> {
  process.stdout.write(question);
  if (process.stdin.isTTY) return readFromTerminal(hidden);
  queued ??= await readAllLines();
  process.stdout.write("\n");
  return queued.shift() ?? "";
}

// --- programa ---------------------------------------------------------------
async function main() {
  console.log("Administrador do painel da Ar Livre\n");

  const email = emailSchema.safeParse(await ask("E-mail: "));
  if (!email.success) throw new Error(email.error.issues[0].message);

  const name = (await ask("Nome (opcional): ")).trim() || null;

  const password = await ask("Senha (mín. 12 caracteres, não aparece na tela): ", true);
  const checked = newPasswordSchema.safeParse(password);
  if (!checked.success) throw new Error(checked.error.issues[0].message);
  if (password !== (await ask("Repita a senha: ", true))) throw new Error("As senhas não são iguais.");

  const passwordHash = await hashPassword(password);
  const existing = await db.user.findUnique({ where: { email: email.data } });

  if (existing) {
    await db.user.update({
      where: { id: existing.id },
      data: {
        passwordHash,
        ...(name ? { name } : {}),
        role: "ADMIN",
        active: true,
        failedLogins: 0,
        lockedUntil: null,
        sessionVersion: { increment: 1 },
      },
    });
    console.log(`\nSenha de ${email.data} atualizada. Sessões antigas foram encerradas.`);
  } else {
    await db.user.create({ data: { email: email.data, name, passwordHash, role: "ADMIN" } });
    console.log(`\nAdministrador ${email.data} criado.`);
  }
}

main()
  .catch((e) => {
    console.error("\nErro:", e instanceof Error ? e.message : e);
    process.exit(1);
  })
  .finally(() => db.$disconnect());
