/** "R$ 60,00", "R$60,00", "60" => 6000 (centavos). Vazio ou inválido => null. */
export function parsePriceToCents(input: string | null | undefined): number | null {
  if (!input) return null;
  const digits = input.replace(/[^\d,.-]/g, "").replace(/\./g, "").replace(",", ".");
  const value = Number.parseFloat(digits);
  return Number.isFinite(value) ? Math.round(value * 100) : null;
}

/** 6000 => "R$60,00" (mesmo formato que o site já exibe). */
export function formatPrice(cents: number | null | undefined): string {
  if (cents == null) return "";
  const [inteiro, decimal] = (cents / 100).toFixed(2).split(".");
  return `R$${inteiro.replace(/\B(?=(\d{3})+(?!\d))/g, ".")},${decimal}`;
}

type AuthorLink = { role: "AUTHOR" | "ORGANIZER"; author: { name: string } };

/** [{Mauricio}, {Marcus}] => "Mauricio / Marcus"; organizadores ganham o sufixo. */
export function formatAuthors(links: AuthorLink[]): string {
  const nomes = links.map((l) => l.author.name).join(" / ");
  const organizadores = links.length > 0 && links.every((l) => l.role === "ORGANIZER");
  return organizadores ? `${nomes} (Organizadores)` : nomes;
}
