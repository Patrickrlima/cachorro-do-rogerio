const brl = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' });

/** 2590 → "R$ 25,90" */
export const formatBRL = (cents: number): string => brl.format((cents || 0) / 100).replace(/\s/g, ' ');

/** "25,90" | "25.90" | "R$ 25,90" → 2590. Retorna null se inválido. */
export function parseBRL(input: string): number | null {
  const clean = input.replace(/[^\d,.-]/g, '').trim();
  if (!clean) return null;
  const normalized = clean.includes(',') ? clean.replace(/\./g, '').replace(',', '.') : clean;
  const n = Number(normalized);
  if (!Number.isFinite(n) || n < 0) return null;
  return Math.round(n * 100);
}

/** Valor em centavos para o campo de edição: 2590 → "25,90" */
export const centsToInput = (cents: number | null | undefined): string =>
  cents == null ? '' : (cents / 100).toFixed(2).replace('.', ',');
