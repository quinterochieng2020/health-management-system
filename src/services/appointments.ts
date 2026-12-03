import { apiRequest } from "@/services/api";
import type { Appointment, ClinicRole, User } from "@/types/clinic";

export interface AppointmentDraft {
  patientId: string;
  doctorId: string;
  dateTime: string;
  reason: string;
}

export async function getAppointmentsForUser(user: User): Promise<Appointment[]> {
  if (user.role === "PATIENT") return apiRequest<Appointment[]>("/appointments/me");
  if (user.role === "DOCTOR") return apiRequest<Appointment[]>("/appointments/assigned");
  return apiRequest<Appointment[]>("/appointments");
}

export async function createAppointment(
  draft: AppointmentDraft,
  _actor: User,
): Promise<Appointment> {
  return apiRequest<Appointment>("/appointments", {
    method: "POST",
    body: JSON.stringify(draft),
  });
}

export async function updateAppointment(
  id: string,
  updates: Partial<Pick<Appointment, "dateTime" | "reason" | "status">>,
  _actor: User,
): Promise<Appointment> {
  return apiRequest<Appointment>(`/appointments/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

export async function cancelAppointment(id: string, _actor: User): Promise<Appointment> {
  return apiRequest<Appointment>(`/appointments/${encodeURIComponent(id)}/cancel`, {
    method: "PATCH",
  });
}

export function getClinicRolesForQueue(role: ClinicRole): boolean {
  return role === "RECEPTIONIST" || role === "ADMIN";
}