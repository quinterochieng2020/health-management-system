import { mockStore } from "@/services/mock-store";
import { apiRequest, isMockMode } from "@/services/api";
import { recordAuditEvent } from "@/services/audit";
import type { Appointment, AppointmentStatus, ClinicRole, User } from "@/types/clinic";

export interface AppointmentDraft {
  patientId: string;
  doctorId: string;
  dateTime: string;
  reason: string;
}

export async function getAppointmentsForUser(user: User): Promise<Appointment[]> {
  if (isMockMode) {
    const appointments = mockStore.getAppointments();
    if (user.role === "PATIENT") {
      return appointments.filter((appointment) => appointment.patientId === user.id);
    }
    if (user.role === "DOCTOR") {
      return appointments.filter((appointment) => appointment.doctorId === user.id);
    }
    return appointments;
  }

  if (user.role === "PATIENT") return apiRequest<Appointment[]>("/appointments/me");
  if (user.role === "DOCTOR") return apiRequest<Appointment[]>("/appointments/assigned");
  return apiRequest<Appointment[]>("/appointments");
}

export async function createAppointment(
  draft: AppointmentDraft,
  actor: User,
): Promise<Appointment> {
  if (!isMockMode) return apiRequest<Appointment>("/appointments", {
    method: "POST",
    body: JSON.stringify(draft),
  });

  const users = mockStore.getUsers();
  const patient = users.find((user) => user.id === draft.patientId);
  const doctor = users.find((user) => user.id === draft.doctorId);
  if (!patient || patient.role !== "PATIENT" || !doctor || doctor.role !== "DOCTOR") {
    throw new Error("Choose an available patient and clinician.");
  }

  const appointment: Appointment = {
    ...draft,
    id: `apt-${Date.now()}`,
    patientName: patient.name,
    doctorName: doctor.name,
    status: "PENDING",
    dateTime: new Date(draft.dateTime).toISOString(),
  };
  mockStore.setAppointments([appointment, ...mockStore.getAppointments()]);
  recordAuditEvent(actor, "CREATED_APPOINTMENT", "APPOINTMENT", appointment.id);
  return appointment;
}

export async function updateAppointment(
  id: string,
  updates: Partial<Pick<Appointment, "dateTime" | "reason" | "status">>,
  actor: User,
): Promise<Appointment> {
  if (!isMockMode) {
    return apiRequest<Appointment>(`/appointments/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    });
  }

  const current = mockStore.getAppointments().find((appointment) => appointment.id === id);
  if (!current) throw new Error("Appointment not found.");
  const nextStatus: AppointmentStatus = updates.status ?? current.status;
  const appointment = { ...current, ...updates, status: nextStatus };
  mockStore.setAppointments(
    mockStore.getAppointments().map((item) => (item.id === id ? appointment : item)),
  );

  if (updates.status === "CONFIRMED") {
    recordAuditEvent(actor, "CONFIRMED_APPOINTMENT", "APPOINTMENT", id);
  } else if (updates.status === "COMPLETED") {
    recordAuditEvent(actor, "COMPLETED_APPOINTMENT", "APPOINTMENT", id);
  } else if (updates.dateTime) {
    recordAuditEvent(actor, "RESCHEDULED_APPOINTMENT", "APPOINTMENT", id);
  }
  return appointment;
}

export async function cancelAppointment(id: string, actor: User): Promise<Appointment> {
  if (!isMockMode) {
    return apiRequest<Appointment>(`/appointments/${encodeURIComponent(id)}/cancel`, {
      method: "PATCH",
    });
  }
  const appointment = await updateAppointment(id, { status: "CANCELLED" }, actor);
  recordAuditEvent(actor, "CANCELLED_APPOINTMENT", "APPOINTMENT", id);
  return appointment;
}

export function getClinicRolesForQueue(role: ClinicRole): boolean {
  return role === "RECEPTIONIST" || role === "ADMIN";
}