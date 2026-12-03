import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { Role, AppointmentStatus, AuditAction, ResourceType } from '../../generated/prisma/enums.js';
import type { AuthUser } from '../auth/auth.types.js';
import { PrismaService } from '../prisma/prisma.service.js';

@Injectable()
export class AppointmentsService {
  constructor(private readonly prisma: PrismaService) {}

  findAll() {
    return this.prisma.appointment.findMany({ orderBy: { dateTime: 'desc' } });
  }

  findMine(patientId: string) {
    return this.prisma.appointment.findMany({ where: { patientId }, orderBy: { dateTime: 'desc' } });
  }

  findAssigned(doctorId: string) {
    return this.prisma.appointment.findMany({ where: { doctorId }, orderBy: { dateTime: 'desc' } });
  }

  async create(dto: { patientId: string; doctorId: string; dateTime: string; reason: string }, actor: AuthUser) {
    const patient = await this.prisma.user.findUnique({ where: { id: dto.patientId } });
    const doctor = await this.prisma.user.findUnique({ where: { id: dto.doctorId } });
    if (!patient || patient.role !== Role.PATIENT) throw new BadRequestException('Choose a valid patient');
    if (!doctor || doctor.role !== Role.DOCTOR) throw new BadRequestException('Choose a valid clinician');

    const dateTime = new Date(dto.dateTime);
    if (Number.isNaN(dateTime.getTime())) throw new BadRequestException('Invalid appointment date');

    const appointment = await this.prisma.appointment.create({
      data: { patientId: patient.id, patientName: patient.name, doctorId: doctor.id, doctorName: doctor.name, dateTime, reason: dto.reason.trim(), status: AppointmentStatus.PENDING },
    });
    await this.audit(actor, AuditAction.CREATED_APPOINTMENT, ResourceType.APPOINTMENT, appointment.id);
    return appointment;
  }

  async update(id: string, dto: Partial<{ dateTime: string; reason: string; status: AppointmentStatus }>, actor: AuthUser) {
    const current = await this.prisma.appointment.findUnique({ where: { id } });
    if (!current) throw new NotFoundException('Appointment not found');
    if (actor.role === Role.PATIENT && current.patientId !== actor.id) throw new ForbiddenException();

    const data: { reason?: string; status?: AppointmentStatus; dateTime?: Date } = {};
    if (dto.reason !== undefined) data.reason = dto.reason.trim();
    if (dto.status !== undefined) data.status = dto.status;
    if (dto.dateTime !== undefined) {
      const dateTime = new Date(dto.dateTime);
      if (Number.isNaN(dateTime.getTime())) throw new BadRequestException('Invalid appointment date');
      data.dateTime = dateTime;
    }

    const appointment = await this.prisma.appointment.update({ where: { id }, data });
    const action = dto.status === AppointmentStatus.CONFIRMED
      ? AuditAction.CONFIRMED_APPOINTMENT
      : dto.status === AppointmentStatus.COMPLETED
        ? AuditAction.COMPLETED_APPOINTMENT
        : dto.dateTime
          ? AuditAction.RESCHEDULED_APPOINTMENT
          : null;
    if (action) await this.audit(actor, action, ResourceType.APPOINTMENT, id);
    return appointment;
  }

  async cancel(id: string, actor: AuthUser) {
    const appointment = await this.prisma.appointment.update({
      where: { id },
      data: { status: AppointmentStatus.CANCELLED },
    }).catch(() => { throw new NotFoundException('Appointment not found'); });
    await this.audit(actor, AuditAction.CANCELLED_APPOINTMENT, ResourceType.APPOINTMENT, id);
    return appointment;
  }

  private audit(actor: AuthUser, action: AuditAction, resourceType: ResourceType, resourceId: string) {
    return this.prisma.auditLog.create({ data: { actorId: actor.id, actorName: actor.name, actorRole: actor.role, action, resourceType, resourceId } });
  }
}
