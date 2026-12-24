import type { Role, User } from "@prisma/client";
import { db } from "@/server/db";
import { burnTime, hashPassword, verifyPassword } from "./password";

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

/** Conta temporariamente bloqueada por excesso de tentativas erradas. */
export class LockedError extends Error {
  constructor(public minutes: number) {
    super(`LOCKED:${minutes}`);
  }
}

export type AuthUser = {
  id: string;
  email: string;
  name: string | null;
  role: Role;
  sv: number; // versão da sessão (muda quando a senha é trocada)
};

async function registerFailure(id: string) {
  const u = await db.user.update({
    where: { id },
    data: { failedLogins: { increment: 1 } },
    select: { failedLogins: true },
  });
  if (u.failedLogins >= MAX_FAILED_LOGINS) {
    await db.user.update({
      where: { id },
      data: {
        failedLogins: 0,
        lockedUntil: new Date(Date.now() + LOCK_MINUTES * 60_000),
      },
    });
  }
}

/**
 * Confere a senha respeitando o bloqueio e contando as tentativas erradas.
 * Usada tanto no login quanto na troca de senha (que exige a senha atual).
 */
export async function checkPassword(user: User, password: string): Promise<boolean> {
  const now = new Date();
  if (user.lockedUntil && user.lockedUntil > now) {
    throw new LockedError(Math.ceil((user.lockedUntil.getTime() - now.getTime()) / 60_000));
  }
  const ok = await verifyPassword(password, user.passwordHash);
  if (!ok) {
    await registerFailure(user.id);
    return false;
  }
  if (user.failedLogins > 0 || user.lockedUntil) {
    await db.user.update({ where: { id: user.id }, data: { failedLogins: 0, lockedUntil: null } });
  }
  return true;
}

/** Retorna o usuário se e-mail e senha conferem; null se não; lança LockedError se bloqueado. */
export async function verifyLogin(email: string, password: string): Promise<AuthUser | null> {
  const user = await db.user.findUnique({ where: { email: email.trim().toLowerCase() } });
  if (!user || !user.active) {
    await burnTime(password);
    return null;
  }
  if (!(await checkPassword(user, password))) return null;

  await db.user.update({ where: { id: user.id }, data: { lastLoginAt: new Date() } });
  return { id: user.id, email: user.email, name: user.name, role: user.role, sv: user.sessionVersion };
}

export type ChangePasswordResult = { ok: true } | { ok: false; error: string };

export async function changePassword(
  userId: string,
  currentPassword: string,
  newPassword: string,
): Promise<ChangePasswordResult> {
  const user = await db.user.findUnique({ where: { id: userId } });
  if (!user || !user.active) return { ok: false, error: "Usuário não encontrado." };

  try {
    if (!(await checkPassword(user, currentPassword))) {
      return { ok: false, error: "A senha atual está incorreta." };
    }
  } catch (e) {
    if (e instanceof LockedError) {
      return { ok: false, error: `Muitas tentativas erradas. Tente de novo em ${e.minutes} min.` };
    }
    throw e;
  }

  await db.user.update({
    where: { id: userId },
    data: {
      passwordHash: await hashPassword(newPassword),
      sessionVersion: { increment: 1 }, // derruba todas as sessões abertas
    },
  });
  return { ok: true };
}
