import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import jwt from 'jsonwebtoken';
import { AuthGuard } from './auth.guard.js';

function contextFor(authorization?: string, isPublic = false, roles?: string[]) {
  const request = { headers: authorization ? { authorization } : {} };
  const reflector = new Reflector();
  const guard = new AuthGuard(reflector);
  vi.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: string) => {
    if (key === 'isPublic') return isPublic;
    if (key === 'roles') return roles;
    return undefined;
  });
  const context = {
    getHandler: () => ({}),
    getClass: () => ({}),
    switchToHttp: () => ({ getRequest: () => request }),
  } as unknown as ExecutionContext;
  return { guard, context, request };
}

describe('AuthGuard', () => {
  it('allows public routes without a token', () => {
    const { guard, context } = contextFor(undefined, true);
    expect(guard.canActivate(context)).toBe(true);
  });

  it('rejects missing bearer tokens', () => {
    const { guard, context } = contextFor();
    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });

  it('rejects invalid JWTs', () => {
    const { guard, context } = contextFor('Bearer invalid-token');
    expect(() => guard.canActivate(context)).toThrow(UnauthorizedException);
  });

  it('attaches a verified user and allows an authorized role', () => {
    const token = jwt.sign({ sub: 'admin-1', name: 'Admin', email: 'admin@test.com', role: 'ADMIN' }, 'test-secret');
    process.env.JWT_SECRET = 'test-secret';
    const { guard, context, request } = contextFor(`Bearer ${token}`, false, ['ADMIN']);
    expect(guard.canActivate(context)).toBe(true);
    expect(request.user).toMatchObject({ id: 'admin-1', role: 'ADMIN' });
  });

  it('returns forbidden for a valid token with a disallowed role', () => {
    const token = jwt.sign({ sub: 'patient-1', name: 'Patient', email: 'patient@test.com', role: 'PATIENT' }, 'test-secret');
    process.env.JWT_SECRET = 'test-secret';
    const { guard, context } = contextFor(`Bearer ${token}`, false, ['ADMIN']);
    expect(() => guard.canActivate(context)).toThrow(ForbiddenException);
  });
});
