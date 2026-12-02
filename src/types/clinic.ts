export type ClinicRole = "PATIENT" | "DOCTOR" | "RECEPTIONIST" | "ADMIN";

export type AppointmentStatus = "PENDING" | "CONFIRMED" | "COMPLETED" | "CANCELLED";

export interface User {
  id: string;
  name: string;
  email: string;
  role: ClinicRole;
}

export interface Appointment {
  id: string;
  patientId: string;
  patientName: string;
  doctorId: string;
  doctorName: string;
  dateTime: string;
  reason: string;
  status: AppointmentStatus;
}

export interface VisitNote {
  id: string;
  appointmentId: string;
  patientId: string;
  doctorId: string;
  diagnosis: string;
  clinicalNotes: string;
  prescription: string;
  createdAt: string;
}

export type AuditAction =
  | "VIEWED_NOTE"
  | "CREATED_NOTE"
  | "UPDATED_NOTE"
  | "CONFIRMED_APPOINTMENT"
  | "COMPLETED_APPOINTMENT"
  | "RESCHEDULED_APPOINTMENT"
  | "CANCELLED_APPOINTMENT"
  | "CREATED_APPOINTMENT"
  | "UPDATED_USER"
  | "DELETED_USER";

export interface AuditLog {
  id: string;
  actorId: string;
  actorName: string;
  actorRole: ClinicRole;
  action: AuditAction;
  resourceType: "APPOINTMENT" | "VISIT_NOTE" | "USER";
  resourceId: string;
  timestamp: string;
}