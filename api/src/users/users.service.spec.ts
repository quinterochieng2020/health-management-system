import { ConflictException, NotFoundException } from '@nestjs/common';
import { Role } from '../../generated/prisma/enums.js';
import { UsersService } from './users.service.js';

describe('UsersService', () => {
  const prisma = {
    user: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn(), delete: vi.fn() },
    auditLog: { create: vi.fn() },
  };
  const service = new UsersService(prisma as any);
  const actor = { id: 'admin-1', name: 'Admin', email: 'admin@test.com', role: Role.ADMIN };

  beforeEach(() => vi.clearAllMocks());

  it('normalizes and creates a user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'u1', name: 'Test User', email: 'test@example.com', role: Role.PATIENT });

    const result = await service.create({ name: '  Test User  ', email: '  TEST@EXAMPLE.COM  ', role: Role.PATIENT }, actor);

    expect(prisma.user.create).toHaveBeenCalledWith({ data: { name: 'Test User', email: 'test@example.com', role: Role.PATIENT } });
    expect(result.email).toBe('test@example.com');
  });

  it('rejects duplicate emails', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'existing' });
    await expect(service.create({ name: 'Duplicate', email: 'existing@test.com', role: Role.PATIENT }, actor)).rejects.toBeInstanceOf(ConflictException);
  });

  it('maps Prisma unique constraint errors on update to conflict', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', email: 'old@test.com' });
    prisma.user.update.mockRejectedValue({ code: 'P2002' });
    await expect(service.update('u1', { email: 'taken@test.com' }, actor)).rejects.toBeInstanceOf(ConflictException);
  });

  it('rejects deleting an unknown user', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.remove('missing', actor)).rejects.toBeInstanceOf(NotFoundException);
  });
});
