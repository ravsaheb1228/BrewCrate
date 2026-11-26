import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../../database/prisma.service';
import {
  CreateInvoiceDto,
  RecordPaymentDto,
  AuthUser,
  PaginatedResponse,
  InvoiceStatus,
  StockMovementType,
  applyOwnershipScope,
} from '@brewcrate/shared';
import { PaginationDto } from '../../common/dto/pagination.dto';
import * as nodemailer from 'nodemailer';

@Injectable()
export class InvoicesService {
  private transporter: nodemailer.Transporter;

  constructor(private readonly prisma: PrismaService) {
    this.transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'localhost',
      port: Number(process.env.SMTP_PORT) || 1025,
      secure: false,
    });
  }

  async findAll(
    pagination: PaginationDto,
    user: AuthUser,
    status?: string,
  ): Promise<PaginatedResponse<any>> {
    let where: any = {};
    where = applyOwnershipScope('Invoice', user, where);

    if (status && status !== 'ALL') {
      where.status = status;
    }

    if (pagination.search) {
      where.OR = [
        { invoiceNumber: { contains: pagination.search, mode: 'insensitive' } },
        { company: { name: { contains: pagination.search, mode: 'insensitive' } } },
      ];
    }

    const [total, data] = await Promise.all([
      (this.prisma.client as any).invoice.count({ where }),
      (this.prisma.client as any).invoice.findMany({
        where,
        skip: pagination.skip,
        take: pagination.limit,
        orderBy: { createdAt: 'desc' },
        include: {
          company: { select: { id: true, name: true } },
          contact: { select: { id: true, firstName: true, lastName: true } },
          deal: { select: { id: true, title: true } },
          createdBy: { select: { id: true, name: true, email: true } },
          items: {
            include: { product: { select: { id: true, sku: true, name: true } } },
          },
          payments: {
            orderBy: { paidAt: 'desc' },
          },
        },
      }),
    ]);

    return {
      data,
      meta: {
        page: pagination.page,
        limit: pagination.limit,
        total,
        totalPages: Math.ceil(total / pagination.limit),
        hasNextPage: pagination.page < Math.ceil(total / pagination.limit),
        hasPrevPage: pagination.page > 1,
      },
    };
  }

  async findOne(id: string, user: AuthUser) {
    let where: any = { id };
    where = applyOwnershipScope('Invoice', user, where);

    const invoice = await (this.prisma.client as any).invoice.findFirst({
      where,
      include: {
        company: true,
        contact: true,
        deal: true,
        createdBy: { select: { id: true, name: true, email: true } },
        items: {
          include: { product: true },
        },
        payments: {
          orderBy: { paidAt: 'desc' },
        },
      },
    });

    if (!invoice) {
      throw new NotFoundException(`Invoice with ID ${id} not found`);
    }

    return invoice;
  }

  /**
   * Creates a draft invoice.
   * Number assignment and stock deduction are deferred until issue (DRAFT -> SENT).
   */
  async create(dto: CreateInvoiceDto, user: AuthUser) {
    return (this.prisma.client as any).$transaction(async (tx: any) => {
      let subtotal = 0;
      let taxTotal = 0;
      let discountTotal = 0;

      const itemsData = dto.items.map((item) => {
        const lineGross = Number(item.quantity) * Number(item.unitPrice);
        const lineDiscount = Number(item.discount || 0);
        const lineNet = Math.max(0, lineGross - lineDiscount);
        const lineTax = lineNet * Number(item.taxRate || 0);
        const lineTotal = lineNet + lineTax;

        subtotal += lineNet;
        taxTotal += lineTax;
        discountTotal += lineDiscount;

        return {
          productId: item.productId,
          description: item.description,
          quantity: item.quantity,
          unitPrice: item.unitPrice,
          unitCost: item.unitPrice, // Snapshot
          discount: lineDiscount,
          taxRate: item.taxRate || 0,
          total: lineTotal,
        };
      });

      const total = subtotal + taxTotal;

      const invoice = await tx.invoice.create({
        data: {
          quoteId: dto.quoteId || null,
          dealId: dto.dealId || null,
          companyId: dto.companyId,
          contactId: dto.contactId || null,
          status: InvoiceStatus.DRAFT,
          dueDate: new Date(dto.dueDate),
          currency: dto.currency || 'USD',
          subtotal,
          discountTotal,
          taxTotal,
          total,
          amountPaid: 0,
          notes: dto.notes || null,
          createdById: user.id,
          items: {
            create: itemsData,
          },
        },
        include: {
          items: true,
          company: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'CREATE',
          entityType: 'Invoice',
          entityId: invoice.id,
          after: invoice,
        },
      });

      return invoice;
    });
  }

  /**
   * Key Business Rule 3: Invoice issuing decrements stock via StockMovement inside a single
   * transaction; fails with clear error if stock is insufficient.
   * Key Business Rule 4: Sequential gapless numbering per year via atomic row-locking upsert.
   */
  async issue(id: string, user: AuthUser) {
    const invoice = await this.findOne(id, user);

    if (invoice.status !== InvoiceStatus.DRAFT) {
      throw new BadRequestException(`Invoice is already in ${invoice.status} status`);
    }

    return (this.prisma.client as any).$transaction(async (tx: any) => {
      // 1. Lock products in sorted ID order to avoid deadlocks under concurrency
      const productIds = invoice.items.map((i: any) => i.productId);
      const lockedProducts = await this.prisma.lockProductsInOrder(tx, productIds);
      const productMap = new Map(lockedProducts.map((p) => [p.id, p]));

      // 2. Validate stock sufficiency for all items
      for (const item of invoice.items) {
        const product = productMap.get(item.productId);
        if (!product) {
          throw new NotFoundException(`Product ${item.productId} not found`);
        }
        const qtyOnHand = Number(product.quantityOnHand);
        const requested = Number(item.quantity);

        if (qtyOnHand < requested) {
          throw new BadRequestException(
            `Insufficient stock for "${product.name}". Available: ${qtyOnHand}, Requested: ${requested}`,
          );
        }
      }

      // 3. Generate atomic gapless sequence number (INV-YYYY-XXXX)
      const invoiceNumber = await this.prisma.getNextSequenceNumber(tx, 'INV');

      // 4. Deduct stock and record StockMovement for each line item
      for (const item of invoice.items) {
        const product = productMap.get(item.productId)!;
        const currentQty = Number(product.quantityOnHand);
        const deductQty = Number(item.quantity);
        const newBalance = currentQty - deductQty;

        await tx.product.update({
          where: { id: product.id },
          data: { quantityOnHand: newBalance },
        });

        await tx.stockMovement.create({
          data: {
            productId: product.id,
            type: StockMovementType.SALE,
            quantity: -deductQty,
            balanceAfter: newBalance,
            referenceType: 'Invoice',
            referenceId: invoiceNumber,
            note: `Stock dispatch for Invoice ${invoiceNumber}`,
            createdById: user.id,
          },
        });
      }

      // 5. Update invoice to SENT with assigned number and issue date
      const updatedInvoice = await tx.invoice.update({
        where: { id },
        data: {
          invoiceNumber,
          status: InvoiceStatus.SENT,
          issueDate: new Date(),
        },
        include: {
          items: true,
          company: true,
        },
      });

      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'STATUS_CHANGE',
          entityType: 'Invoice',
          entityId: id,
          before: { status: InvoiceStatus.DRAFT },
          after: { status: InvoiceStatus.SENT, invoiceNumber },
        },
      });

      return updatedInvoice;
    });
  }

  /**
   * Voids an issued invoice: restores deducted stock and writes RETURN stock movements.
   */
  async void(id: string, user: AuthUser) {
    const invoice = await this.findOne(id, user);

    if (invoice.status === InvoiceStatus.DRAFT) {
      throw new BadRequestException('Cannot void a DRAFT invoice. You can delete draft invoices.');
    }
    if (invoice.status === InvoiceStatus.VOID) {
      throw new BadRequestException('Invoice is already VOID.');
    }

    return (this.prisma.client as any).$transaction(async (tx: any) => {
      // 1. Lock products in order
      const productIds = invoice.items.map((i: any) => i.productId);
      const lockedProducts = await this.prisma.lockProductsInOrder(tx, productIds);
      const productMap = new Map(lockedProducts.map((p) => [p.id, p]));

      // 2. Return stock for each line item
      for (const item of invoice.items) {
        const product = productMap.get(item.productId);
        if (product) {
          const currentQty = Number(product.quantityOnHand);
          const returnQty = Number(item.quantity);
          const newBalance = currentQty + returnQty;

          await tx.product.update({
            where: { id: product.id },
            data: { quantityOnHand: newBalance },
          });

          await tx.stockMovement.create({
            data: {
              productId: product.id,
              type: StockMovementType.RETURN,
              quantity: returnQty,
              balanceAfter: newBalance,
              referenceType: 'Invoice',
              referenceId: invoice.invoiceNumber || invoice.id,
              note: `Void invoice ${invoice.invoiceNumber || invoice.id} stock return`,
              createdById: user.id,
            },
          });
        }
      }

      // 3. Update status to VOID
      const updatedInvoice = await tx.invoice.update({
        where: { id },
        data: {
          status: InvoiceStatus.VOID,
        },
        include: {
          items: true,
          company: true,
        },
      });

      // 4. AuditLog
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'STATUS_CHANGE',
          entityType: 'Invoice',
          entityId: id,
          before: { status: invoice.status },
          after: { status: InvoiceStatus.VOID },
        },
      });

      return updatedInvoice;
    });
  }

  /**
   * Key Business Rule 5: Recording payments updates invoice status automatically
   * (PARTIALLY_PAID / PAID). Overpayment is strictly rejected.
   */
  async recordPayment(dto: RecordPaymentDto, user: AuthUser) {
    const invoice = await this.findOne(dto.invoiceId, user);

    if (invoice.status === InvoiceStatus.DRAFT) {
      throw new BadRequestException('Cannot record payment against a DRAFT invoice. Issue invoice first.');
    }
    if (invoice.status === InvoiceStatus.PAID) {
      throw new BadRequestException('Invoice is already fully paid.');
    }
    if (invoice.status === InvoiceStatus.VOID) {
      throw new BadRequestException('Cannot record payment against a VOID invoice.');
    }

    return (this.prisma.client as any).$transaction(async (tx: any) => {
      // Row lock invoice
      const [lockedInvoice] = (await tx.$queryRawUnsafe(
        `SELECT id, total, "amountPaid", status FROM "Invoice" WHERE id = $1::uuid FOR UPDATE;`,
        dto.invoiceId,
      )) as Array<{ id: string; total: any; amountPaid: any; status: string }>;

      const currentPaid = Number(lockedInvoice.amountPaid);
      const totalAmount = Number(lockedInvoice.total);
      const paymentAmount = Number(dto.amount);
      const newPaidTotal = currentPaid + paymentAmount;

      // Overpayment check
      if (newPaidTotal > totalAmount + 0.001) {
        const remaining = totalAmount - currentPaid;
        throw new BadRequestException(
          `Overpayment rejected. Outstanding balance is $${remaining.toFixed(2)}, attempted payment: $${paymentAmount.toFixed(2)}.`,
        );
      }

      // Determine new status
      const isFullPayment = Math.abs(newPaidTotal - totalAmount) < 0.01 || newPaidTotal >= totalAmount;
      const newStatus = isFullPayment ? InvoiceStatus.PAID : InvoiceStatus.PARTIALLY_PAID;

      // 1. Create Payment record
      const payment = await tx.payment.create({
        data: {
          invoiceId: dto.invoiceId,
          amount: paymentAmount,
          currency: dto.currency || 'USD',
          method: dto.method,
          paidAt: dto.paidAt ? new Date(dto.paidAt) : new Date(),
          reference: dto.reference || null,
          notes: dto.notes || null,
          createdById: user.id,
        },
      });

      // 2. Update invoice amountPaid and status
      const updatedInvoice = await tx.invoice.update({
        where: { id: dto.invoiceId },
        data: {
          amountPaid: newPaidTotal,
          status: newStatus,
        },
        include: {
          payments: true,
          company: true,
        },
      });

      // 3. Write AuditLog
      await tx.auditLog.create({
        data: {
          userId: user.id,
          action: 'UPDATE',
          entityType: 'Invoice',
          entityId: dto.invoiceId,
          before: { amountPaid: currentPaid, status: lockedInvoice.status },
          after: { amountPaid: newPaidTotal, status: newStatus, paymentId: payment.id },
        },
      });

      return {
        invoice: updatedInvoice,
        payment,
      };
    });
  }

  /**
   * Generates a PDF invoice buffer using pdfkit.
   */
  async generatePdf(id: string, user: AuthUser): Promise<Buffer> {
    const invoice = await this.findOne(id, user);
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    const PDFDocument = require('pdfkit');

    return new Promise((resolve, reject) => {
      const doc = new PDFDocument({ margin: 50 });
      const buffers: Buffer[] = [];
      doc.on('data', (chunk: Buffer) => buffers.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(buffers)));
      doc.on('error', (err: any) => reject(err));

      // Header
      doc.fontSize(20).text('BrewCrate Specialty Coffee Wholesalers', { align: 'left' });
      doc.fontSize(10).text('100 Roastmaster Way, Seattle, WA 98101', { align: 'left' });
      doc.text('orders@brewcrate.coffee | (206) 555-0199', { align: 'left' });
      doc.moveDown();

      // Invoice metadata
      doc.fontSize(16).text(`INVOICE: ${invoice.invoiceNumber || 'DRAFT'}`, { align: 'right' });
      doc.fontSize(10).text(`Status: ${invoice.status}`, { align: 'right' });
      doc.text(`Date: ${new Date(invoice.createdAt).toLocaleDateString()}`, { align: 'right' });
      doc.text(`Due Date: ${new Date(invoice.dueDate).toLocaleDateString()}`, { align: 'right' });
      doc.moveDown();

      // Bill To
      doc.fontSize(12).text('BILL TO:', { underline: true });
      doc.fontSize(10).text(invoice.company?.name || 'Client');
      if (invoice.company?.address) doc.text(invoice.company.address);
      if (invoice.company?.city) doc.text(`${invoice.company.city}, ${invoice.company.country || 'US'}`);
      doc.moveDown();

      // Line Items Table Header
      const headerY = doc.y;
      doc.font('Helvetica-Bold');
      doc.text('Item Description', 50, headerY, { width: 250 });
      doc.text('Qty', 300, headerY, { width: 50, align: 'right' });
      doc.text('Unit Price', 370, headerY, { width: 70, align: 'right' });
      doc.text('Total', 460, headerY, { width: 80, align: 'right' });
      doc.moveDown(0.5);
      doc.font('Helvetica');

      // Table line
      doc.strokeColor('#aaaaaa').lineWidth(1).moveTo(50, doc.y).lineTo(540, doc.y).stroke();
      doc.moveDown(0.5);

      // Line items
      for (const item of invoice.items) {
        const itemY = doc.y;
        doc.text(item.description, 50, itemY, { width: 250 });
        doc.text(String(item.quantity), 300, itemY, { width: 50, align: 'right' });
        doc.text(`$${Number(item.unitPrice).toFixed(2)}`, 370, itemY, { width: 70, align: 'right' });
        doc.text(`$${Number(item.total).toFixed(2)}`, 460, itemY, { width: 80, align: 'right' });
        doc.moveDown();
      }

      doc.strokeColor('#aaaaaa').lineWidth(1).moveTo(50, doc.y).lineTo(540, doc.y).stroke();
      doc.moveDown();

      // Totals
      doc.font('Helvetica-Bold');
      doc.text(`Subtotal: $${Number(invoice.subtotal).toFixed(2)}`, { align: 'right' });
      doc.text(`Tax Total: $${Number(invoice.taxTotal).toFixed(2)}`, { align: 'right' });
      doc.fontSize(12).text(`Grand Total: $${Number(invoice.total).toFixed(2)} USD`, { align: 'right' });
      doc.text(`Amount Paid: $${Number(invoice.amountPaid).toFixed(2)}`, { align: 'right' });
      const balanceDue = Number(invoice.total) - Number(invoice.amountPaid);
      doc.text(`Balance Due: $${balanceDue.toFixed(2)} USD`, { align: 'right' });

      doc.end();
    });
  }

  /**
   * Sends invoice PDF to client email via Nodemailer.
   */
  async sendEmail(id: string, user: AuthUser, recipientEmail?: string): Promise<{ sent: boolean; messageId: string }> {
    const invoice = await this.findOne(id, user);
    const to = recipientEmail || invoice.contact?.email || 'accounts@client.com';
    const pdfBuffer = await this.generatePdf(id, user);

    const info = await this.transporter.sendMail({
      from: '"BrewCrate Accounting" <billing@brewcrate.coffee>',
      to,
      subject: `BrewCrate Invoice ${invoice.invoiceNumber || id}`,
      text: `Hello,\n\nPlease find attached invoice ${invoice.invoiceNumber || id} for ${invoice.company?.name}.\n\nTotal: $${Number(invoice.total).toFixed(2)} USD\nDue Date: ${new Date(invoice.dueDate).toLocaleDateString()}\n\nThank you for your business!\nBrewCrate Wholesale`,
      attachments: [
        {
          filename: `Invoice-${invoice.invoiceNumber || id}.pdf`,
          content: pdfBuffer,
          contentType: 'application/pdf',
        },
      ],
    });

    return {
      sent: true,
      messageId: info.messageId,
    };
  }
}
