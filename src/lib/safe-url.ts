/**
 * Devolve o endereço se (e só se) ele for um link http ou https.
 *
 * Por que existe: um link "javascript:..." num <a href> executa código quando
 * alguém clica. O Zod já recusa esses valores no cadastro (veja
 * validations/common.ts), mas esta função é a SEGUNDA trava, usada na hora de
 * mostrar o link no site: se um valor ruim chegar ao banco por outro caminho
 * (mexida direta no banco, bug futuro), ele simplesmente não vira link.
 *
 * Usa new URL() em vez de olhar o começo do texto porque o navegador também
 * ignora espaços, tabs e quebras de linha no início ("  java\tscript:...").
 */
export function safeHttpUrl(value: string | null | undefined): string | undefined {
  if (typeof value !== "string") return undefined;
  const v = value.trim();
  if (v === "") return undefined;
  try {
    const { protocol } = new URL(v);
    return protocol === "http:" || protocol === "https:" ? v : undefined;
  } catch {
    return undefined;
  }
}
