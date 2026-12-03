import 'dotenv/config';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  AppointmentStatus,
  AuditAction,
  ResourceType,
  Role,
} from '../generated/prisma/enums.js';
import { PrismaClient } from '../generated/prisma/client.js';

const adapter = new PrismaPg({
  connectionString: process.env.DATABASE_URL,
});
const prisma = new PrismaClient({ adapter });

async function main() {
  await prisma.auditLog.deleteMany();
  await prisma.visitNote.deleteMany();
  await prisma.appointment.deleteMany();
  await prisma.user.deleteMany();

  await prisma.user.createMany({
    data: [
      { id: 'user-patient-01', name: 'Hannah Clarke', email: 'hannah@example.com', role: Role.PATIENT },
      { id: 'user-doctor-01', name: 'Dr. Elena Hart', email: 'elena@example.com', role: Role.DOCTOR },
      { id: 'user-reception-01', name: 'Maya Bennett', email: 'maya@example.com', role: Role.RECEPTIONIST },
      { id: 'user-admin-01', name: 'Jordan Ellis', email: 'jordan@example.com', role: Role.ADMIN },
      { id: 'user-patient-02', name: 'Noah Williams', email: 'noah@example.com', role: Role.PATIENT },
      { id: 'user-doctor-02', name: 'Dr. Omar Nwosu', email: 'omar@example.com', role: Role.DOCTOR },
    ],
  });

  await prisma.appointment.createMany({
    data: [
      { id: 'apt-1001', patientId: 'user-patient-01', patientName: 'Hannah Clarke', doctorId: 'user-doctor-01', doctorName: 'Dr. Elena Hart', dateTime: new Date('2026-12-03T09:15:00.000Z'), reason: 'Follow-up consultation', status: AppointmentStatus.CONFIRMED },
      { id: 'apt-1002', patientId: 'user-patient-02', patientName: 'Noah Williams', doctorId: 'user-doctor-01', doctorName: 'Dr. Elena Hart', dateTime: new Date('2026-12-03T10:30:00.000Z'), reason: 'Seasonal allergy review', status: AppointmentStatus.PENDING },
      { id: 'apt-1003', patientId: 'user-patient-01', patientName: 'Hannah Clarke', doctorId: 'user-doctor-01', doctorName: 'Dr. Elena Hart', dateTime: new Date('2026-11-18T13:00:00.000Z'), reason: 'Annual wellness visit', status: AppointmentStatus.COMPLETED },
      { id: 'apt-1004', patientId: 'user-patient-02', patientName: 'Noah Williams', doctorId: 'user-doctor-02', doctorName: 'Dr. Omar Nwosu', dateTime: new Date('2026-12-04T11:30:00.000Z'), reason: 'Medication review', status: AppointmentStatus.CONFIRMED },
      { id: 'apt-1005', patientId: 'user-patient-01', patientName: 'Hannah Clarke', doctorId: 'user-doctor-02', doctorName: 'Dr. Omar Nwosu', dateTime: new Date('2026-12-05T08:45:00.000Z'), reason: 'Routine check-in', status: AppointmentStatus.PENDING },
      { id: 'apt-1006', patientId: 'user-patient-02', patientName: 'Noah Williams', doctorId: 'user-doctor-01', doctorName: 'Dr. Elena Hart', dateTime: new Date('2026-11-20T14:15:00.000Z'), reason: 'Initial consultation', status: AppointmentStatus.COMPLETED },
      { id: 'apt-1007', patientId: 'user-patient-01', patientName: 'Hannah Clarke', doctorId: 'user-doctor-01', doctorName: 'Dr. Elena Hart', dateTime: new Date('2026-11-22T09:45:00.000Z'), reason: 'Rescheduling request', status: AppointmentStatus.CANCELLED },
    ],
  });

  await prisma.visitNote.createMany({
    data: [
      { id: 'note-2001', appointmentId: 'apt-1003', patientId: 'user-patient-01', doctorId: 'user-doctor-01', diagnosis: 'Routine wellness review', clinicalNotes: 'Vitals within expected range. Discussed sleep routine, hydration, and a gradual return to regular exercise.', prescription: 'No new medication prescribed.', createdAt: new Date('2026-11-18T13:42:00.000Z') },
      { id: 'note-2002', appointmentId: 'apt-1006', patientId: 'user-patient-02', doctorId: 'user-doctor-01', diagnosis: 'Seasonal allergic rhinitis', clinicalNotes: 'Symptoms are mild and intermittent. Reviewed common triggers and discussed monitoring symptoms over the next two weeks.', prescription: 'Continue current over-the-counter antihistamine as directed.', createdAt: new Date('2026-11-20T15:02:00.000Z') },
    ],
  });

  await prisma.auditLog.createMany({
    data: [
      { id: 'audit-3001', actorId: 'user-doctor-01', actorName: 'Dr. Elena Hart', actorRole: Role.DOCTOR, action: AuditAction.VIEWED_NOTE, resourceType: ResourceType.VISIT_NOTE, resourceId: 'note-2002', timestamp: new Date('2026-12-02T15:18:00.000Z') },
      { id: 'audit-3002', actorId: 'user-reception-01', actorName: 'Maya Bennett', actorRole: Role.RECEPTIONIST, action: AuditAction.CONFIRMED_APPOINTMENT, resourceType: ResourceType.APPOINTMENT, resourceId: 'apt-1001', timestamp: new Date('2026-12-02T14:42:00.000Z') },
      { id: 'audit-3003', actorId: 'user-doctor-01', actorName: 'Dr. Elena Hart', actorRole: Role.DOCTOR, action: AuditAction.CREATED_NOTE, resourceType: ResourceType.VISIT_NOTE, resourceId: 'note-2001', timestamp: new Date('2026-11-18T13:42:00.000Z') },
      { id: 'audit-3004', actorId: 'user-reception-01', actorName: 'Maya Bennett', actorRole: Role.RECEPTIONIST, action: AuditAction.CREATED_APPOINTMENT, resourceType: ResourceType.APPOINTMENT, resourceId: 'apt-1005', timestamp: new Date('2026-12-02T12:06:00.000Z') },
    ],
  });

  console.log('Seeded 6 users, 7 appointments, 2 visit notes, and 4 audit logs.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
