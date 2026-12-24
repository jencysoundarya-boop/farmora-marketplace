export type QuantityUnitCode =
  | 'KG'
  | 'GRAM'
  | 'BUNCH'
  | 'LITER'
  | 'ML'
  | 'DOZEN'
  | 'PIECE'
  | 'PACK';

export interface QuantityOptionPreset {
  label: string;
  quantityInBaseUnits: number;
  sortOrder: number;
}

/** Convert rupees (string | number) cleanly to exact integer paise. */
export function rupeesToPaise(
  value: string | number | { toString(): string } | null | undefined,
): number {
  const num = Number(value ?? 0);
  if (!Number.isFinite(num)) return 0;
  return Math.round(num * 100);
}

/** Convert exact integer paise back to 2-decimal rupee string. */
export function paiseToRupeesString(paise: number): string {
  return (Math.round(paise) / 100).toFixed(2);
}

/** Convert exact integer paise back to rounded rupee number. */
export function paiseToRupees(paise: number): number {
  return Math.round(paise) / 100;
}

/** Compute effective unit price in integer paise after product discount %. */
export function computeEffectiveUnitPricePaise(
  basePriceInr: string | number,
  discountPercent?: string | number | null,
): number {
  const basePaise = rupeesToPaise(basePriceInr);
  const pct = Math.max(0, Math.min(100, Number(discountPercent ?? 0)));
  if (!Number.isFinite(pct) || pct <= 0) return basePaise;
  return Math.round((basePaise * (100 - pct)) / 100);
}

/**
 * Compute price in integer paise for a selected quantity option.
 * Uses farmer customPriceInr when provided; otherwise uses:
 *   Price = (quantityInBaseUnits) * basePricePerUnit
 * For KG products, 250g has quantityInBaseUnits = 0.25 -> (250/1000) * pricePerKg.
 */
export function computeOptionPricePaise(params: {
  basePriceInr: string | number;
  discountPercent?: string | number | null;
  quantityInBaseUnits: string | number;
  customPriceInr?: string | number | null;
}): {
  mrpPaise: number;
  effectivePaise: number;
  savingsPaise: number;
} {
  const qty = Number(params.quantityInBaseUnits);
  const safeQty = Number.isFinite(qty) && qty > 0 ? qty : 0;

  const hasCustom =
    params.customPriceInr !== null &&
    params.customPriceInr !== undefined &&
    Number(params.customPriceInr) > 0;

  const mrpPaise = hasCustom
    ? rupeesToPaise(params.customPriceInr)
    : Math.round(rupeesToPaise(params.basePriceInr) * safeQty);

  const effectivePaise = hasCustom
    ? Math.round(
        (mrpPaise * (100 - Math.max(0, Math.min(100, Number(params.discountPercent ?? 0))))) /
          100,
      )
    : Math.round(
        computeEffectiveUnitPricePaise(
          params.basePriceInr,
          params.discountPercent,
        ) * safeQty,
      );

  return {
    mrpPaise,
    effectivePaise,
    savingsPaise: Math.max(0, mrpPaise - effectivePaise),
  };
}

/** Standard quick-commerce quantity option presets by product unit. */
export function getDefaultQuantityPresets(
  unit: QuantityUnitCode,
): QuantityOptionPreset[] {
  switch (unit) {
    case 'KG':
      return [
        { label: '250 g', quantityInBaseUnits: 0.25, sortOrder: 1 },
        { label: '500 g', quantityInBaseUnits: 0.5, sortOrder: 2 },
        { label: '750 g', quantityInBaseUnits: 0.75, sortOrder: 3 },
        { label: '1 kg', quantityInBaseUnits: 1, sortOrder: 4 },
        { label: '1.5 kg', quantityInBaseUnits: 1.5, sortOrder: 5 },
        { label: '2 kg', quantityInBaseUnits: 2, sortOrder: 6 },
        { label: '3 kg', quantityInBaseUnits: 3, sortOrder: 7 },
        { label: '5 kg', quantityInBaseUnits: 5, sortOrder: 8 },
      ];
    case 'GRAM':
      return [
        { label: '250 g', quantityInBaseUnits: 250, sortOrder: 1 },
        { label: '500 g', quantityInBaseUnits: 500, sortOrder: 2 },
        { label: '750 g', quantityInBaseUnits: 750, sortOrder: 3 },
        { label: '1 kg', quantityInBaseUnits: 1000, sortOrder: 4 },
      ];
    case 'LITER':
      return [
        { label: '250 ml', quantityInBaseUnits: 0.25, sortOrder: 1 },
        { label: '500 ml', quantityInBaseUnits: 0.5, sortOrder: 2 },
        { label: '1 L', quantityInBaseUnits: 1, sortOrder: 3 },
        { label: '2 L', quantityInBaseUnits: 2, sortOrder: 4 },
      ];
    case 'ML':
      return [
        { label: '250 ml', quantityInBaseUnits: 250, sortOrder: 1 },
        { label: '500 ml', quantityInBaseUnits: 500, sortOrder: 2 },
        { label: '1 L', quantityInBaseUnits: 1000, sortOrder: 3 },
      ];
    case 'PIECE':
      return [
        { label: '1 pc', quantityInBaseUnits: 1, sortOrder: 1 },
        { label: '2 pcs', quantityInBaseUnits: 2, sortOrder: 2 },
        { label: '4 pcs', quantityInBaseUnits: 4, sortOrder: 3 },
        { label: '6 pcs', quantityInBaseUnits: 6, sortOrder: 4 },
        { label: '12 pcs', quantityInBaseUnits: 12, sortOrder: 5 },
      ];
    case 'BUNCH':
      return [
        { label: '1 bunch', quantityInBaseUnits: 1, sortOrder: 1 },
        { label: '2 bunches', quantityInBaseUnits: 2, sortOrder: 2 },
        { label: '3 bunches', quantityInBaseUnits: 3, sortOrder: 3 },
      ];
    case 'DOZEN':
      return [
        { label: '6 pcs', quantityInBaseUnits: 0.5, sortOrder: 1 },
        { label: '12 pcs', quantityInBaseUnits: 1, sortOrder: 2 },
        { label: '24 pcs', quantityInBaseUnits: 2, sortOrder: 3 },
      ];
    case 'PACK':
      return [
        { label: '1 pack', quantityInBaseUnits: 1, sortOrder: 1 },
        { label: '2 packs', quantityInBaseUnits: 2, sortOrder: 2 },
        { label: '3 packs', quantityInBaseUnits: 3, sortOrder: 3 },
        { label: '5 packs', quantityInBaseUnits: 5, sortOrder: 4 },
      ];
    default:
      return [
        { label: '1', quantityInBaseUnits: 1, sortOrder: 1 },
        { label: '2', quantityInBaseUnits: 2, sortOrder: 2 },
      ];
  }
}

/** Human-friendly display label for a fractional/integer base quantity. */
export function formatSmartQuantity(
  quantity: string | number,
  unit: QuantityUnitCode,
): string {
  const num = Number(quantity);
  if (!Number.isFinite(num)) return `0 ${unit.toLowerCase()}`;
  if (unit === 'KG') {
    if (num < 1) return `${Math.round(num * 1000)} g`;
    return `${Number.isInteger(num) ? num : Number(num.toFixed(2))} kg`;
  }
  if (unit === 'LITER') {
    if (num < 1) return `${Math.round(num * 1000)} ml`;
    return `${Number.isInteger(num) ? num : Number(num.toFixed(2))} L`;
  }
  if (unit === 'GRAM') {
    if (num >= 1000 && num % 1000 === 0) return `${num / 1000} kg`;
    return `${Math.round(num)} g`;
  }
  if (unit === 'ML') {
    if (num >= 1000 && num % 1000 === 0) return `${num / 1000} L`;
    return `${Math.round(num)} ml`;
  }
  if (unit === 'PIECE') {
    return `${Number.isInteger(num) ? num : Number(num.toFixed(2))} ${num === 1 ? 'pc' : 'pcs'}`;
  }
  if (unit === 'PACK') {
    return `${Number.isInteger(num) ? num : Number(num.toFixed(2))} ${num === 1 ? 'pack' : 'packs'}`;
  }
  if (unit === 'BUNCH') {
    return `${Number.isInteger(num) ? num : Number(num.toFixed(2))} ${num === 1 ? 'bunch' : 'bunches'}`;
  }
  if (unit === 'DOZEN') {
    if (num === 0.5) return '6 pcs';
    return `${Number.isInteger(num) ? num : Number(num.toFixed(2))} dozen`;
  }
  return `${num} ${String(unit).toLowerCase()}`;
}
