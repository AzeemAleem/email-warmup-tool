/**
 * Project unit quantities — multiple values for multi-price quotes.
 * First quantity auto-fills quotation / invoice; others stay as selectable options.
 */

export function normalizeProjectQuantities(value: unknown): number[] {
  if (value == null) return [];
  const list = Array.isArray(value)
    ? value
    : typeof value === "string"
      ? value.split(/[,;\s]+/)
      : [];
  const out: number[] = [];
  const seen = new Set<number>();
  for (const raw of list) {
    const n =
      typeof raw === "number"
        ? raw
        : Number(String(raw).replace(/[^0-9.]/g, ""));
    if (!Number.isFinite(n) || n < 1) continue;
    const qty = Math.floor(n);
    if (seen.has(qty)) continue;
    seen.add(qty);
    out.push(qty);
  }
  return out;
}

/** First quantity used for auto-fill on quotation / invoice. */
export function firstProjectQuantity(value: unknown): number | null {
  const qs = normalizeProjectQuantities(value);
  return qs[0] ?? null;
}

export function formatProjectQuantity(n: number): string {
  return String(Math.floor(n));
}
