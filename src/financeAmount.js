export const amountInput = new Intl.NumberFormat('pt-BR', { useGrouping: false, minimumFractionDigits: 2 });

export function cents(input) {
  const match = input.trim().replace(/^R\$\s*/, '').match(/^(\d+|\d{1,3}(?:\.\d{3})+)(?:,(\d{1,2}))?$/);
  if (!match) return null;
  const result = Number(match[1].replaceAll('.', '')) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  return Number.isSafeInteger(result) ? result : null;
}
