import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role } from '../../generated/prisma/enums.js';
import type { AuthUser } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class VisitNotesService {
  constructor(private readonly prisma: PrismaService) {}

  findMine(patientId: string) {
    return this.prisma.visitNote.findMany({ where: { patientId }, orderBy: { createdAt: 'desc' } });
  }

  async findPatient(patientId: string, actor: AuthUser) {
    if (actor.role !== Role.ADMIN && actor.role !== Role.DOCTOR && actor.role !== Role.RECEPTIONIST) {
      throw new ForbiddenException('You cannot view patient history');
    }
    if (actor.role === Role.DOCTOR) {
      const assigned = await this.prisma.appointment.findFirst({ where: { patientId, doctorId: actor.id } });
      if (!assigned) throw new ForbiddenException('Patient history is available only for assigned patients');
    }

    const notes = await this.prisma.visitNote.findMany({ where: { patientId }, orderBy: { createdAt: 'desc' } });
    await Promise.all(notes.map((note) => this.audit(actor, 'VIEWED_NOTE', 'VISIT_NOTE', note.id)));
    return notes;
  }

  async create(dto: { appointmentId: string; patientId: string; doctorId: string; diagnosis: string; clinicalNotes: string; prescription: string }, actor: AuthUser) {
    if (actor.role !== Role.DOCTOR && actor.role !== Role.ADMIN) throw new ForbiddenException('Only doctors can create visit notes');
    const note = await this.prisma.visitNote.create({ data: dto });
    await this.audit(actor, 'CREATED_NOTE', 'VISIT_NOTE', note.id);
    return note;
  }

  async update(id: string, dto: Partial<{ appointmentId: string; patientId: string; doctorId: string; diagnosis: string; clinicalNotes: string; prescription: string }>, actor: AuthUser) {
    if (actor.role !== Role.DOCTOR && actor.role !== Role.ADMIN) throw new ForbiddenException('Only doctors can update visit notes');
    const current = await this.prisma.visitNote.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Visit note not found');
    if (actor.role === Role.DOCTOR && current.doctorId !== actor.id) throw new ForbiddenException('Only the treating doctor can update this note');

    const note = await this.prisma.visitNote.update({ where: { id }, data: dto });
    await this.audit(actor, 'UPDATED_NOTE', 'VISIT_NOTE', id);
    return note;
  }

  private audit(actor: AuthUser, action: 'VIEWED_NOTE' | 'CREATED_NOTE' | 'UPDATED_NOTE', resourceType: 'VISIT_NOTE', resourceId: string) {
    return this.prisma.auditLog.create({ data: { actorId: actor.id, actorName: actor.name, actorRole: actor.role, action, resourceType, resourceId } });
  }
}
