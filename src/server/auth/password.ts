import bcrypt from "bcryptjs";

const COST = 12; // ~300 ms por verificação: barato para quem acerta, caro para quem tenta adivinhar

export function hashPassword(password: string) {
  return bcrypt.hash(password, COST);
}

export function verifyPassword(password: string, hash: string) {
  return bcrypt.compare(password, hash);
}

// Hash de uma senha aleatória que ninguém conhece. Quando o e-mail não existe,
// comparamos contra ele só para gastar o mesmo tempo: assim não dá para descobrir
// quais e-mails existem medindo a demora da resposta.
const DUMMY_HASH = "$2b$12$PD1KtesuY447IgroBxOCkOo1168fvXtPKgUOhgsth90eOiaad1kV6";

export async function burnTime(password: string) {
  await bcrypt.compare(password, DUMMY_HASH);
}
