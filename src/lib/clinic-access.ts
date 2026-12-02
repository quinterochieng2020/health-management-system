import type { Appointment, ClinicRole } from "@/types/clinic";

export type PortalSection =
  | "overview"
  | "appointments"
  | "history"
  | "schedule"
  | "patients"
  | "queue"
  | "users"
  | "audit";

const sectionsByRole: Record<ClinicRole, PortalSection[]> = {
  PATIENT: ["overview", "appointments", "history"],
  DOCTOR: ["overview", "schedule", "patients"],
  RECEPTIONIST: ["overview", "queue"],
  ADMIN: ["overview", "users", "audit"],
};

export function getSectionsForRole(role: ClinicRole): PortalSection[] {
  return [...sectionsByRole[role]];
}

export function canAccessSection(role: ClinicRole, section: PortalSection): boolean {
  return sectionsByRole[role].includes(section);
}

export function canViewPatientHistory(
  role: ClinicRole,
  doctorId: string,
  patientId: string,
  appointments: Appointment[],
): boolean {
  return (
    role === "DOCTOR" &&
    appointments.some(
      (appointment) =>
        appointment.doctorId === doctorId &&
        appointment.patientId === patientId &&
        appointment.status !== "CANCELLED",
    )
  );
}