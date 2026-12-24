import type { User } from "@prisma/client";
import { getServerSession } from "next-auth";
import { redirect } from "next/navigation";
import { options } from "@/app/api/auth/[...nextauth]/options";
import { db } from "@/server/db";

/**
 * Devolve o administrador logado ou null. Além de olhar o cookie, confere no
 * banco se a conta continua ativa e se a sessão não foi derrubada (troca de senha).
 */
export async function getAdmin(): Promise<User | null> {
  const session = await getServerSession(options);
  const id = session?.user?.id;
  if (!id) return null;

  const user = await db.user.findUnique({ where: { id } });
  if (!user || !user.active || user.role !== "ADMIN") return null;
  if (user.sessionVersion !== session.user.sv) return null;
  return user;
}

/**
 * Use no topo de TODA página e ação do painel. Não basta checar no layout:
 * o Next não executa o layout de novo a cada navegação entre páginas.
 */
export async function requireAdmin(): Promise<User> {
  const user = await getAdmin();
  if (!user) redirect("/login");
  return user;
}
