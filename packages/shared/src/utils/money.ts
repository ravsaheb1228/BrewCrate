import Decimal from 'decimal.js';

Decimal.set({ precision: 28, rounding: Decimal.ROUND_HALF_UP });

export interface LineItemInput {
  quantity: number | string | Decimal;
  unitPrice: number | string | Decimal;
  discount?: number | string | Decimal; // Fixed discount amount
  taxRate?: number | string | Decimal; // e.g. 0.08 for 8%
  unitCost?: number | string | Decimal; // Snapshot cost price
}

export interface CalculatedLineItem {
  quantity: string;
  unitPrice: string;
  discount: string;
  taxRate: string;
  subtotal: string; // (quantity * unitPrice) - discount
  taxAmount: string; // subtotal * taxRate
  total: string; // subtotal + taxAmount
  unitCost?: string;
  cogs?: string; // quantity * unitCost
  grossProfit?: string; // subtotal - cogs
  profitMarginPercent?: string; // (grossProfit / subtotal) * 100
}

export interface DocumentTotals {
  subtotal: string; // Sum of (qty * unitPrice)
  discountTotal: string; // Sum of line discounts
  netSubtotal: string; // subtotal - discountTotal
  taxTotal: string; // Sum of line taxes
  total: string; // netSubtotal + taxTotal
  totalCogs?: string;
  totalGrossProfit?: string;
  overallMarginPercent?: string;
}

export function toDecimal(val: number | string | Decimal | undefined | null): Decimal {
  if (val === undefined || val === null || val === '') return new Decimal(0);
  return new Decimal(val);
}

export function roundMoney(d: Decimal): string {
  return d.toFixed(2);
}

export function calculateLineItem(item: LineItemInput): CalculatedLineItem {
  const qty = toDecimal(item.quantity);
  const price = toDecimal(item.unitPrice);
  const discount = toDecimal(item.discount);
  const taxRate = toDecimal(item.taxRate);

  const rawItemTotal = qty.times(price);
  const discountedSubtotal = Decimal.max(0, rawItemTotal.minus(discount));
  const taxAmount = discountedSubtotal.times(taxRate);
  const lineTotal = discountedSubtotal.plus(taxAmount);

  const result: CalculatedLineItem = {
    quantity: qty.toString(),
    unitPrice: roundMoney(price),
    discount: roundMoney(discount),
    taxRate: taxRate.toString(),
    subtotal: roundMoney(discountedSubtotal),
    taxAmount: roundMoney(taxAmount),
    total: roundMoney(lineTotal),
  };

  if (item.unitCost !== undefined && item.unitCost !== null) {
    const cost = toDecimal(item.unitCost);
    const cogs = qty.times(cost);
    const grossProfit = discountedSubtotal.minus(cogs);
    const margin = discountedSubtotal.isZero()
      ? new Decimal(0)
      : grossProfit.dividedBy(discountedSubtotal).times(100);

    result.unitCost = roundMoney(cost);
    result.cogs = roundMoney(cogs);
    result.grossProfit = roundMoney(grossProfit);
    result.profitMarginPercent = margin.toFixed(2);
  }

  return result;
}

export function calculateDocumentTotals(items: LineItemInput[]): DocumentTotals {
  let subtotalAcc = new Decimal(0);
  let discountAcc = new Decimal(0);
  let taxAcc = new Decimal(0);
  let cogsAcc = new Decimal(0);
  let hasCosts = false;

  for (const item of items) {
    const qty = toDecimal(item.quantity);
    const price = toDecimal(item.unitPrice);
    const discount = toDecimal(item.discount);
    const taxRate = toDecimal(item.taxRate);

    const rawLine = qty.times(price);
    const discountedLine = Decimal.max(0, rawLine.minus(discount));
    const tax = discountedLine.times(taxRate);

    subtotalAcc = subtotalAcc.plus(rawLine);
    discountAcc = discountAcc.plus(discount);
    taxAcc = taxAcc.plus(tax);

    if (item.unitCost !== undefined && item.unitCost !== null) {
      hasCosts = true;
      const cost = toDecimal(item.unitCost);
      cogsAcc = cogsAcc.plus(qty.times(cost));
    }
  }

  const netSubtotal = Decimal.max(0, subtotalAcc.minus(discountAcc));
  const total = netSubtotal.plus(taxAcc);

  const totals: DocumentTotals = {
    subtotal: roundMoney(subtotalAcc),
    discountTotal: roundMoney(discountAcc),
    netSubtotal: roundMoney(netSubtotal),
    taxTotal: roundMoney(taxAcc),
    total: roundMoney(total),
  };

  if (hasCosts) {
    const grossProfit = netSubtotal.minus(cogsAcc);
    const margin = netSubtotal.isZero()
      ? new Decimal(0)
      : grossProfit.dividedBy(netSubtotal).times(100);

    totals.totalCogs = roundMoney(cogsAcc);
    totals.totalGrossProfit = roundMoney(grossProfit);
    totals.overallMarginPercent = margin.toFixed(2);
  }

  return totals;
}
