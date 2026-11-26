import { calculateLineItem, calculateDocumentTotals } from './money';

describe('Money Calculations Utility', () => {
  it('correctly calculates line item totals with quantity, price, fixed discount, and tax', () => {
    // 5 bags of coffee @ $20.00 each = $100.00
    // Discount: $10.00 fixed = $90.00 net subtotal
    // Tax: 8% (0.08) = $7.20
    // Total = $97.20
    const result = calculateLineItem({
      quantity: 5,
      unitPrice: 20,
      discount: 10,
      taxRate: 0.08,
      unitCost: 8, // COGS = 5 * 8 = 40
    });

    expect(result.quantity).toBe('5');
    expect(result.unitPrice).toBe('20.00');
    expect(result.discount).toBe('10.00');
    expect(result.subtotal).toBe('90.00');
    expect(result.taxAmount).toBe('7.20');
    expect(result.total).toBe('97.20');
    expect(result.cogs).toBe('40.00');
    expect(result.grossProfit).toBe('50.00');
    expect(result.profitMarginPercent).toBe('55.56');
  });

  it('handles zero discount and zero tax without floating point inaccuracies', () => {
    const result = calculateLineItem({
      quantity: 3,
      unitPrice: 19.99,
      discount: 0,
      taxRate: 0,
    });

    expect(result.subtotal).toBe('59.97');
    expect(result.taxAmount).toBe('0.00');
    expect(result.total).toBe('59.97');
  });

  it('aggregates document totals accurately across multiple line items', () => {
    const items = [
      {
        quantity: 10, // 10 * 15 = 150
        unitPrice: 15,
        discount: 5, // subtotal = 145
        taxRate: 0.1, // tax = 14.50
        unitCost: 7, // cogs = 70
      },
      {
        quantity: 2, // 2 * 50 = 100
        unitPrice: 50,
        discount: 0, // subtotal = 100
        taxRate: 0.05, // tax = 5.00
        unitCost: 25, // cogs = 50
      },
    ];

    const totals = calculateDocumentTotals(items);

    expect(totals.subtotal).toBe('250.00');
    expect(totals.discountTotal).toBe('5.00');
    expect(totals.netSubtotal).toBe('245.00');
    expect(totals.taxTotal).toBe('19.50');
    expect(totals.total).toBe('264.50');
    expect(totals.totalCogs).toBe('120.00');
    expect(totals.totalGrossProfit).toBe('125.00');
    expect(totals.overallMarginPercent).toBe('51.02');
  });
});
