import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import jwt from 'jsonwebtoken';
import request from 'supertest';
import { App } from 'supertest/types.js';
import { AppModule } from '../src/app.module.js';
import { PrismaService } from '../src/prisma/prisma.service.js';
import { Role } from '../generated/prisma/enums.js';

describe('Clinic API (e2e)', () => {
  let app: INestApplication<App>;

  const prisma = {
    $connect: vi.fn(),
    $disconnect: vi.fn(),
    user: {
      findUnique: vi.fn(),
      findMany: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
    },
    appointment: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      findFirst: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    visitNote: {
      findMany: vi.fn(),
      findUnique: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    },
    auditLog: { findMany: vi.fn(), create: vi.fn() },
  };

  beforeAll(async () => {
    process.env.JWT_SECRET = 'e2e-test-secret';
    process.env.DEMO_USER_PASSWORD = 'demo123';

    const moduleFixture: TestingModule = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .compile();

    app = moduleFixture.createNestApplication();
    app.enableCors();
    await app.init();
  });

  beforeEach(() => vi.clearAllMocks());

  afterAll(async () => {
    await app.close();
  });

  function token(role: Role, id = 'test-user') {
    return jwt.sign({ sub: id, name: 'Test User', email: 'test@example.com', role }, 'e2e-test-secret', { expiresIn: '1h' });
  }

  it('returns 401 without authentication', async () => {
    await request(app.getHttpServer()).get('/users').expect(401);
  });

  it('returns 403 for a valid token without the required role', async () => {
    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token(Role.PATIENT)}`)
      .expect(403);
  });

  it('logs in a known account and returns a bearer token', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'admin-1', name: 'Jordan Ellis', email: 'jordan@example.com', role: Role.ADMIN,
    });

    const response = await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'JORDAN@EXAMPLE.COM', password: 'demo123' })
      .expect(201);

    expect(response.body.accessToken).toEqual(expect.any(String));
    expect(response.body.user).toMatchObject({ id: 'admin-1', role: Role.ADMIN });
  });

  it('rejects bad credentials', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ email: 'missing@example.com', password: 'demo123' })
      .expect(401);
  });

  it('allows authorized users to list and create users', async () => {
    prisma.user.findMany.mockResolvedValue([{ id: 'u1', name: 'Hannah', email: 'hannah@example.com', role: Role.PATIENT }]);
    await request(app.getHttpServer())
      .get('/users')
      .set('Authorization', `Bearer ${token(Role.ADMIN, 'admin-1')}`)
      .expect(200);

    prisma.user.findUnique.mockResolvedValue(null);
    prisma.user.create.mockResolvedValue({ id: 'u2', name: 'New User', email: 'new@example.com', role: Role.PATIENT });
    prisma.auditLog.create.mockResolvedValue({ id: 'log-1' });

    await request(app.getHttpServer())
      .post('/users')
      .set('Authorization', `Bearer ${token(Role.RECEPTIONIST, 'reception-1')}`)
      .send({ name: 'New User', email: 'new@example.com', role: Role.PATIENT })
      .expect(201);
  });

  it('creates appointments and rejects invalid appointment dates', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({ id: 'p1', name: 'Patient', role: Role.PATIENT })
      .mockResolvedValueOnce({ id: 'd1', name: 'Doctor', role: Role.DOCTOR });
    prisma.appointment.create.mockResolvedValue({ id: 'a1', status: 'PENDING' });
    prisma.auditLog.create.mockResolvedValue({ id: 'log-1' });

    await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${token(Role.RECEPTIONIST, 'reception-1')}`)
      .send({ patientId: 'p1', doctorId: 'd1', dateTime: '2026-12-10T10:00:00Z', reason: 'Check-up' })
      .expect(201);

    await request(app.getHttpServer())
      .post('/appointments')
      .set('Authorization', `Bearer ${token(Role.RECEPTIONIST, 'reception-1')}`)
      .send({ patientId: 'p1', doctorId: 'd1', dateTime: 'invalid', reason: 'Check-up' })
      .expect(400);
  });

  it('limits visit-note history to assigned doctors', async () => {
    prisma.appointment.findFirst.mockResolvedValue(null);

    await request(app.getHttpServer())
      .get('/visit-notes/patient/p1')
      .set('Authorization', `Bearer ${token(Role.DOCTOR, 'd1')}`)
      .expect(403);
  });

  it('allows an admin to read audit logs', async () => {
    prisma.auditLog.findMany.mockResolvedValue([]);
    await request(app.getHttpServer())
      .get('/audit-logs')
      .set('Authorization', `Bearer ${token(Role.ADMIN, 'admin-1')}`)
      .expect(200)
      .expect([]);
  });
});
