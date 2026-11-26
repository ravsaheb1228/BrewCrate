import { PrismaService } from './prisma.service';

describe('PrismaService Concurrency & Number Sequence', () => {
  let prismaService: PrismaService;
  let mockTx: any;

  beforeEach(() => {
    prismaService = new PrismaService();
    mockTx = {
      $queryRawUnsafe: jest.fn(),
    };
  });

  it('generates atomic sequential invoice number with padding', async () => {
    mockTx.$queryRawUnsafe.mockResolvedValue([{ lastNumber: 42 }]);

    const invoiceNumber = await prismaService.getNextSequenceNumber(mockTx, 'INV', 2026);

    expect(invoiceNumber).toBe('INV-2026-0042');
    expect(mockTx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('ON CONFLICT (name)'),
      'INV-2026',
    );
  });

  it('locks products in sorted ID order to avoid deadlocks', async () => {
    const unsortedIds = ['c-uuid', 'a-uuid', 'b-uuid', 'a-uuid'];
    mockTx.$queryRawUnsafe.mockResolvedValue([]);

    await prismaService.lockProductsInOrder(mockTx, unsortedIds);

    // Verify parameters are sorted and deduplicated: ['a-uuid', 'b-uuid', 'c-uuid']
    expect(mockTx.$queryRawUnsafe).toHaveBeenCalledWith(
      expect.stringContaining('ORDER BY id ASC FOR UPDATE'),
      'a-uuid',
      'b-uuid',
      'c-uuid',
    );
  });
});
