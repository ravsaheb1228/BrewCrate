import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import { InvoiceStatus } from '@brewcrate/shared';
import * as nodemailer from 'nodemailer';

@Injectable()
export class JobsService {
  private readonly logger = new Logger(JobsService.name);
  private transporter: nodemailer.Transporter;

  constructor(private readonly prisma: PrismaService) {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'localhost',
      port: parseInt(process.env.SMTP_PORT || '1025', 10),
      secure: false,
    });
  }

  /**
   * Scans coffee lots & inventory for low stock items (quantityOnHand <= reorderLevel)
   */
  async runStockAlerts() {
    this.logger.log('Executing Stock Alert background job...');
    const lowStockProducts = await (this.prisma.client as any).product.findMany({
      where: {
        isActive: true,
      },
      select: {
        id: true,
        sku: true,
        name: true,
        type: true,
        quantityOnHand: true,
        reorderLevel: true,
        unitOfMeasure: true,
      },
    });

    const alerts = lowStockProducts.filter(
      (p: any) => Number(p.quantityOnHand) <= Number(p.reorderLevel),
    );

    this.logger.log(`Found ${alerts.length} products at or below reorder level.`);

    return {
      timestamp: new Date().toISOString(),
      job: 'stock-alerts',
      itemsScanned: lowStockProducts.length,
      alertsCount: alerts.length,
      alerts: alerts.map((p: any) => ({
        id: p.id,
        sku: p.sku,
        name: p.name,
        type: p.type,
        currentStock: Number(p.quantityOnHand),
        reorderLevel: Number(p.reorderLevel),
        unit: p.unitOfMeasure,
        shortfall: Number(p.reorderLevel) - Number(p.quantityOnHand),
      })),
    };
  }

  /**
   * Scans unpaid issued invoices past due date and dispatches reminders
   */
  async runOverdueInvoiceReminders() {
    this.logger.log('Executing Overdue Invoice Reminders job...');
    const now = new Date();

    const overdueInvoices = await (this.prisma.client as any).invoice.findMany({
      where: {
        status: { in: [InvoiceStatus.SENT, InvoiceStatus.PARTIALLY_PAID] },
        dueDate: { lt: now },
      },
      include: {
        company: {
          select: { id: true, name: true, billingEmail: true },
        },
      },
    });

    this.logger.log(`Found ${overdueInvoices.length} overdue invoices.`);

    const notificationsSent: any[] = [];

    for (const inv of overdueInvoices) {
      const balance = Number(inv.totalAmount) - Number(inv.paidAmount);
      const recipient = inv.company?.billingEmail || 'accounts@brewcrate.coffee';

      try {
        await this.transporter.sendMail({
          from: process.env.SMTP_FROM || 'BrewCrate Billing <billing@brewcrate.coffee>',
          to: recipient,
          subject: `Payment Reminder: Invoice ${inv.invoiceNumber || 'Draft'} is Overdue`,
          text: `Dear ${inv.company?.name || 'Customer'},\n\nThis is a reminder that invoice ${inv.invoiceNumber} with due date ${new Date(inv.dueDate).toLocaleDateString()} has an outstanding balance of $${balance.toFixed(2)}.\n\nPlease process payment at your earliest convenience.\n\nThank you,\nBrewCrate Wholesale Team`,
        });

        notificationsSent.push({
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          company: inv.company?.name,
          recipient,
          balanceDue: balance,
          status: 'SENT',
        });
      } catch (err: any) {
        this.logger.warn(`Failed sending reminder for invoice ${inv.invoiceNumber}: ${err.message}`);
        notificationsSent.push({
          invoiceId: inv.id,
          invoiceNumber: inv.invoiceNumber,
          company: inv.company?.name,
          recipient,
          balanceDue: balance,
          status: 'FAILED',
          error: err.message,
        });
      }
    }

    return {
      timestamp: new Date().toISOString(),
      job: 'overdue-invoices',
      overdueCount: overdueInvoices.length,
      remindersProcessed: notificationsSent,
    };
  }
}
