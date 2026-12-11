import { roundMoney } from "../currency";
import type { CostItemModule, CostLineResult } from "../types";

/**
 * Quantity-tiered fixed labor (PKR):
 * - qty ≤ 100          → 25,000
 * - 101–200            → 40,000
 * - 201–250            → 50,000
 * - 251–300            → 60,000
 * - 301–400            → 80,000
 * - 401–500            → 100,000
 * - above 500          → 100,000 + ceil((qty − 500) / 100) × 20,000
 *   e.g. 501–600 → 120,000; 601–700 → 140,000; …
 */
export function calcLaborAutomaticTotal(quantity: number): number | null {
  if (!Number.isInteger(quantity) || quantity < 1) return null;

  if (quantity <= 100) return 25000;
  if (quantity <= 200) return 40000;
  if (quantity <= 250) return 50000;
  if (quantity <= 300) return 60000;
  if (quantity <= 400) return 80000;
  if (quantity <= 500) return 100000;

  const extraBlocks = Math.ceil((quantity - 500) / 100);
  return 100000 + extraBlocks * 20000;
}

/**
 * Labor: automatic qty-tier fixed total, or manual override.
 */
export function calcLaborCost(
  quantity: number,
  manualTotal: number | null,
): {
  total: number;
  perUnit: number;
  usedAutomatic: boolean;
  automaticTotal: number;
  tierLabel: string;
} | null {
  if (!Number.isInteger(quantity) || quantity < 1) return null;

  const automaticTotal = calcLaborAutomaticTotal(quantity);
  if (automaticTotal == null) return null;

  const usedAutomatic = !(
    manualTotal != null &&
    Number.isFinite(manualTotal) &&
    manualTotal >= 0
  );
  const total = usedAutomatic ? automaticTotal : roundMoney(manualTotal!);
  if (!Number.isFinite(total) || total < 0) return null;

  const perUnit = roundMoney(total / quantity);
  if (!Number.isFinite(perUnit)) return null;

  return {
    total,
    perUnit,
    usedAutomatic,
    automaticTotal,
    tierLabel: laborTierLabel(quantity),
  };
}

export function laborTierLabel(quantity: number): string {
  if (!Number.isInteger(quantity) || quantity < 1) return "";
  if (quantity <= 100) return "≤ 100 units";
  if (quantity <= 200) return "101–200 units";
  if (quantity <= 250) return "201–250 units";
  if (quantity <= 300) return "251–300 units";
  if (quantity <= 400) return "301–400 units";
  if (quantity <= 500) return "401–500 units";
  const hi = 500 + Math.ceil((quantity - 500) / 100) * 100;
  const lo = hi - 99;
  return `${lo}–${hi} units`;
}

export function parseLaborTotal(raw: string): number | null {
  if (raw.trim() === "") return null;
  const n = Number(raw.trim());
  if (!Number.isFinite(n) || n < 0) return null;
  return n;
}

export const laborCostItem: CostItemModule = {
  id: "labor",
  label: "Labor",
  calculate(ctx): CostLineResult | null {
    const { quantity, laborEnabled, laborManualTotal } = ctx;

    if (!laborEnabled) return null;

    const result = calcLaborCost(quantity, laborManualTotal);
    if (!result) return null;

    return {
      id: "labor",
      label: "Labor",
      perUnit: result.perUnit,
      total: result.total,
      meta: {
        status: "ok",
        usedAutomatic: result.usedAutomatic,
        automaticTotal: result.automaticTotal,
        tierLabel: result.tierLabel,
      },
    };
  },
};
