import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AppointmentStatus, AuditAction, Role } from '../../generated/prisma/enums.js';
import { AppointmentsService } from './appointments.service.js';

describe('AppointmentsService', () => {
  const prisma = {
    user: { findUnique: vi.fn() },
    appointment: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    auditLog: { create: vi.fn() },
  };
  const service = new AppointmentsService(prisma as any);
  const actor = { id: 'admin-1', name: 'Admin', email: 'admin@test.com', role: Role.ADMIN };

  beforeEach(() => vi.clearAllMocks());

  it('rejects invalid patient and doctor IDs', async () => {
    prisma.user.findUnique.mockResolvedValueOnce(null).mockResolvedValueOnce(null);
    await expect(service.create({ patientId: 'bad-p', doctorId: 'bad-d', dateTime: '2026-12-10T10:00:00Z', reason: 'Check' }, actor)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an invalid date', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({ id: 'p1', name: 'Patient', role: Role.PATIENT })
      .mockResolvedValueOnce({ id: 'd1', name: 'Doctor', role: Role.DOCTOR });
    await expect(service.create({ patientId: 'p1', doctorId: 'd1', dateTime: 'not-a-date', reason: 'Check' }, actor)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('creates a pending appointment and audit record', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({ id: 'p1', name: 'Patient', role: Role.PATIENT })
      .mockResolvedValueOnce({ id: 'd1', name: 'Doctor', role: Role.DOCTOR });
    prisma.appointment.create.mockResolvedValue({ id: 'a1', status: AppointmentStatus.PENDING });

    const result = await service.create({ patientId: 'p1', doctorId: 'd1', dateTime: '2026-12-10T10:00:00Z', reason: '  Check  ' }, actor);

    expect(prisma.appointment.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ patientName: 'Patient', doctorName: 'Doctor', status: AppointmentStatus.PENDING, reason: 'Check' }),
    }));
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: AuditAction.CREATED_APPOINTMENT }) }));
    expect(result.id).toBe('a1');
  });

  it('prevents a patient from updating another patient appointment', async () => {
    prisma.appointment.findUnique.mockResolvedValue({ id: 'a1', patientId: 'p2' });
    await expect(service.update('a1', { status: AppointmentStatus.CONFIRMED }, { id: 'p1', name: 'Patient', email: 'p@test.com', role: Role.PATIENT })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('returns not found for unknown appointments', async () => {
    prisma.appointment.findUnique.mockResolvedValue(null);
    await expect(service.update('missing', { reason: 'Updated' }, actor)).rejects.toBeInstanceOf(NotFoundException);
  });
});
