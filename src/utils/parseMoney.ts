/**
 * Converts a monetary string such as "$29.99", "Tax: $2.40"
 * or "Total: 32,39" into a number.
 */
export function parseMoney(value: string): number {
  const match = value.replace(/\s/g, '').match(/-?\d+(?:[.,]\d+)?/);

  if (!match) {
    throw new Error(`Unable to parse monetary value: "${value}"`);
  }

  const amount = Number(match[0].replace(',', '.'));

  if (!Number.isFinite(amount)) {
    throw new Error(`Parsed monetary value is not finite: "${value}"`);
  }

  return amount;
}
