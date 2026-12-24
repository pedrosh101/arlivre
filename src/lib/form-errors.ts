import type { ZodError } from "zod";

/**
 * Primeira mensagem de um erro do zod, com o nome do campo na frente ("Título: Informe o título").
 * `labels` traduz o nome interno do campo; caminhos dentro de listas viram "Seção 2", etc.
 */
export function firstIssueMessage(
  error: ZodError,
  labels: Record<string, string>,
  listLabels: Record<string, string> = {},
): string {
  const issue = error.issues[0];
  const [head, index] = issue.path;
  const list = listLabels[String(head)];
  if (list && typeof index === "number") return `${list} ${index + 1}: ${issue.message}`;
  const label = labels[String(head)];
  return label ? `${label}: ${issue.message}` : issue.message;
}

/** "3" => 3; vazio => `fallback`; qualquer outra coisa => null (inválido). */
export function parseSortOrder(raw: string, fallback = 0): number | null {
  const t = raw.trim();
  if (t === "") return fallback;
  return /^-?\d{1,6}$/.test(t) ? Number(t) : null;
}
