import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { Role } from '../../generated/prisma/enums.js';
import { VisitNotesService } from './visit-notes.service.js';

describe('VisitNotesService', () => {
  const prisma = {
    appointment: { findFirst: vi.fn() },
    visitNote: { findMany: vi.fn(), findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    auditLog: { create: vi.fn() },
  };
  const service = new VisitNotesService(prisma as any);
  const doctor = { id: 'd1', name: 'Doctor', email: 'doctor@test.com', role: Role.DOCTOR };

  beforeEach(() => vi.clearAllMocks());

  it('blocks doctors from viewing unassigned patient histories', async () => {
    prisma.appointment.findFirst.mockResolvedValue(null);
    await expect(service.findPatient('p1', doctor)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows assigned doctors and records viewed-note audits', async () => {
    prisma.appointment.findFirst.mockResolvedValue({ id: 'a1' });
    prisma.visitNote.findMany.mockResolvedValue([{ id: 'n1', patientId: 'p1' }]);

    const result = await service.findPatient('p1', doctor);

    expect(result).toHaveLength(1);
    expect(prisma.auditLog.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ action: 'VIEWED_NOTE' }) }));
  });

  it('blocks patients and receptionists from creating visit notes', async () => {
    await expect(service.create({ appointmentId: 'a1', patientId: 'p1', doctorId: 'd1', diagnosis: 'D', clinicalNotes: 'C', prescription: 'P' }, { id: 'p1', name: 'Patient', email: 'p@test.com', role: Role.PATIENT })).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('blocks doctors from updating another doctor visit note', async () => {
    prisma.visitNote.findUnique.mockResolvedValue({ id: 'n1', doctorId: 'd2' });
    await expect(service.update('n1', { diagnosis: 'Updated' }, doctor)).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('returns not found for missing visit notes', async () => {
    prisma.visitNote.findUnique.mockResolvedValue(null);
    await expect(service.update('missing', { diagnosis: 'Updated' }, doctor)).rejects.toBeInstanceOf(NotFoundException);
  });
});
