import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { InvoiceStatus } from '@brewcrate/shared';

@Injectable()
export class ReportsService {
  constructor(private readonly prisma: PrismaService) {}

  async getRevenueReport() {
    const invoices = await (this.prisma.client as any).invoice.findMany({
      where: {
        status: { in: [InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID, InvoiceStatus.PAID] },
      },
      include: {
        items: true,
      },
      orderBy: { issueDate: 'asc' },
    });

    const monthlyMap = new Map<string, { revenue: number; cost: number; count: number }>();

    for (const inv of invoices) {
      const date = inv.issueDate || inv.createdAt;
      const month = date.toISOString().slice(0, 7);

      let rev = monthlyMap.get(month);
      if (!rev) {
        rev = { revenue: 0, cost: 0, count: 0 };
        monthlyMap.set(month, rev);
      }

      const invTotal = Number(inv.totalAmount);
      let invCost = 0;
      for (const item of (inv.items || [])) {
        invCost += Number(item.quantity) * Number(item.unitCost || 0);
      }

      rev.revenue += invTotal;
      rev.cost += invCost;
      rev.count += 1;
    }

    const monthly = Array.from(monthlyMap.entries()).map(([month, data]) => {
      const profit = data.revenue - data.cost;
      const margin = data.revenue > 0 ? (profit / data.revenue) * 100 : 0;
      return {
        month,
        revenue: Math.round(data.revenue * 100) / 100,
        cost: Math.round(data.cost * 100) / 100,
        grossProfit: Math.round(profit * 100) / 100,
        marginPercent: Math.round(margin * 10) / 10,
        invoiceCount: data.count,
      };
    });

    const totalRevenue = monthly.reduce((sum: number, m: any) => sum + m.revenue, 0);
    const totalCost = monthly.reduce((sum: number, m: any) => sum + m.cost, 0);
    const totalProfit = totalRevenue - totalCost;
    const overallMargin = totalRevenue > 0 ? (totalProfit / totalRevenue) * 100 : 0;

    return {
      summary: {
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        totalCost: Math.round(totalCost * 100) / 100,
        grossProfit: Math.round(totalProfit * 100) / 100,
        marginPercent: Math.round(overallMargin * 10) / 10,
      },
      monthly,
    };
  }

  async getArAgingReport() {
    const outstandingInvoices = await (this.prisma.client as any).invoice.findMany({
      where: {
        status: { in: [InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID] },
      },
      include: {
        company: { select: { id: true, name: true, creditLimit: true } },
      },
      orderBy: { dueDate: 'asc' },
    });

    const now = new Date();

    const buckets = {
      current: { label: 'Current (Not Due)', total: 0, invoices: [] as any[] },
      days1_30: { label: '1 - 30 Days', total: 0, invoices: [] as any[] },
      days31_60: { label: '31 - 60 Days', total: 0, invoices: [] as any[] },
      days61_90: { label: '61 - 90 Days', total: 0, invoices: [] as any[] },
      days90Plus: { label: '90+ Days (Overdue)', total: 0, invoices: [] as any[] },
    };

    for (const inv of outstandingInvoices) {
      const balance = Number(inv.totalAmount) - Number(inv.paidAmount);
      const diffMs = now.getTime() - new Date(inv.dueDate).getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24));

      const entry = {
        id: inv.id,
        invoiceNumber: inv.invoiceNumber,
        companyName: inv.company?.name || 'Unknown',
        dueDate: inv.dueDate,
        daysOverdue: Math.max(0, diffDays),
        totalAmount: Number(inv.totalAmount),
        paidAmount: Number(inv.paidAmount),
        balanceDue: Math.round(balance * 100) / 100,
      };

      if (diffDays <= 0) {
        buckets.current.total += balance;
        buckets.current.invoices.push(entry);
      } else if (diffDays <= 30) {
        buckets.days1_30.total += balance;
        buckets.days1_30.invoices.push(entry);
      } else if (diffDays <= 60) {
        buckets.days31_60.total += balance;
        buckets.days31_60.invoices.push(entry);
      } else if (diffDays <= 90) {
        buckets.days61_90.total += balance;
        buckets.days61_90.invoices.push(entry);
      } else {
        buckets.days90Plus.total += balance;
        buckets.days90Plus.invoices.push(entry);
      }
    }

    const totalAr =
      buckets.current.total +
      buckets.days1_30.total +
      buckets.days31_60.total +
      buckets.days61_90.total +
      buckets.days90Plus.total;

    return {
      totalOutstanding: Math.round(totalAr * 100) / 100,
      buckets: {
        current: { ...buckets.current, total: Math.round(buckets.current.total * 100) / 100 },
        days1_30: { ...buckets.days1_30, total: Math.round(buckets.days1_30.total * 100) / 100 },
        days31_60: { ...buckets.days31_60, total: Math.round(buckets.days31_60.total * 100) / 100 },
        days61_90: { ...buckets.days61_90, total: Math.round(buckets.days61_90.total * 100) / 100 },
        days90Plus: { ...buckets.days90Plus, total: Math.round(buckets.days90Plus.total * 100) / 100 },
      },
    };
  }

  async getExecutiveKpis() {
    const [deals, products, invoices] = await Promise.all([
      (this.prisma.client as any).deal.findMany({ select: { value: true, stage: { select: { isWon: true, isLost: true } } } }),
      (this.prisma.client as any).product.findMany({ select: { quantityOnHand: true, costPrice: true, type: true } }),
      (this.prisma.client as any).invoice.findMany({ where: { status: InvoiceStatus.PAID }, select: { totalAmount: true } }),
    ]);

    const activeDeals = deals.filter((d: any) => !d.stage?.isWon && !d.stage?.isLost);
    const wonDeals = deals.filter((d: any) => d.stage?.isWon);
    const lostDeals = deals.filter((d: any) => d.stage?.isLost);

    const pipelineValue = activeDeals.reduce((sum: number, d: any) => sum + Number(d.value), 0);
    const wonValue = wonDeals.reduce((sum: number, d: any) => sum + Number(d.value), 0);
    const totalClosed = wonDeals.length + lostDeals.length;
    const winRate = totalClosed > 0 ? (wonDeals.length / totalClosed) * 100 : 0;

    let inventoryValuation = 0;
    let greenCoffeeKg = 0;
    for (const p of products) {
      const val = Number(p.quantityOnHand) * Number(p.costPrice);
      inventoryValuation += val;
      if (p.type === 'GREEN_BEANS') {
        greenCoffeeKg += Number(p.quantityOnHand);
      }
    }

    const collectedRevenue = invoices.reduce((sum: number, inv: any) => sum + Number(inv.totalAmount), 0);

    return {
      pipelineValue: Math.round(pipelineValue * 100) / 100,
      wonRevenue: Math.round(wonValue * 100) / 100,
      collectedRevenue: Math.round(collectedRevenue * 100) / 100,
      winRatePercent: Math.round(winRate * 10) / 10,
      inventoryValuation: Math.round(inventoryValuation * 100) / 100,
      greenCoffeeOnHandKg: Math.round(greenCoffeeKg * 10) / 10,
    };
  }
}
