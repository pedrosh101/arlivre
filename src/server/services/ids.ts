/** Converte o parâmetro da URL em ID numérico; retorna null se não for válido. */
export function parseId(value: string): number | null {
  return /^\d{1,9}$/.test(value) ? Number(value) : null;
}
