import { AuditLogsService } from './audit-logs.service.js';

describe('AuditLogsService', () => {
  const prisma = {
    auditLog: { findMany: vi.fn() },
  };
  const service = new AuditLogsService(prisma as any);

  beforeEach(() => vi.clearAllMocks());

  it('returns audit logs newest first', async () => {
    const logs = [{ id: 'log-1' }, { id: 'log-2' }];
    prisma.auditLog.findMany.mockResolvedValue(logs);

    await expect(service.findAll()).resolves.toEqual(logs);
    expect(prisma.auditLog.findMany).toHaveBeenCalledWith({
      orderBy: { timestamp: 'desc' },
    });
  });
});
