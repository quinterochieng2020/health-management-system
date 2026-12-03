import { UnauthorizedException } from '@nestjs/common';
import jwt from 'jsonwebtoken';
import { AuthService } from './auth.service.js';
import { Role } from '../../generated/prisma/enums.js';

describe('AuthService', () => {
  const prisma = {
    user: { findUnique: vi.fn() },
  };
  const service = new AuthService(prisma as any);

  beforeEach(() => {
    vi.clearAllMocks();
    process.env.JWT_SECRET = 'unit-test-secret';
    process.env.DEMO_USER_PASSWORD = 'demo123';
  });

  it('rejects missing credentials', async () => {
    await expect(service.login({ email: '', password: '' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('rejects unknown users and wrong passwords', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.login({ email: 'missing@test.com', password: 'demo123' })).rejects.toBeInstanceOf(UnauthorizedException);

    prisma.user.findUnique.mockResolvedValue({ id: 'u1', name: 'User', email: 'user@test.com', role: Role.PATIENT });
    await expect(service.login({ email: ' user@test.com ', password: 'wrong' })).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it('normalizes email and returns a signed token for valid credentials', async () => {
    prisma.user.findUnique.mockResolvedValue({ id: 'u1', name: 'User', email: 'user@test.com', role: Role.PATIENT });
    const result = await service.login({ email: '  USER@TEST.COM ', password: 'demo123' });

    expect(prisma.user.findUnique).toHaveBeenCalledWith({ where: { email: 'user@test.com' } });
    expect(result.user).toEqual({ id: 'u1', name: 'User', email: 'user@test.com', role: Role.PATIENT });
    expect(jwt.verify(result.accessToken, 'unit-test-secret')).toMatchObject({ sub: 'u1', role: Role.PATIENT });
  });
});
