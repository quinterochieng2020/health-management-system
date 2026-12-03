import { canViewPatientHistory } from "@/lib/clinic-access";
import { ApiError, apiRequest } from "@/services/api";
import type { Appointment, User, VisitNote } from "@/types/clinic";

export type VisitNoteDraft = Pick<
  VisitNote,
  "appointmentId" | "patientId" | "doctorId" | "diagnosis" | "clinicalNotes" | "prescription"
>;

export async function getMyVisitNotes(): Promise<VisitNote[]> {
  return apiRequest<VisitNote[]>("/visit-notes/me");
}

export async function getPatientVisitNotes(
  patientId: string,
  doctor: User,
  appointments: Appointment[],
): Promise<VisitNote[]> {
  if (!canViewPatientHistory(doctor.role, doctor.id, patientId, appointments)) {
    throw new ApiError("Patient history is available only for patients assigned to you.", 403);
  }
  return apiRequest<VisitNote[]>(`/visit-notes/patient/${encodeURIComponent(patientId)}`);
}

export async function createVisitNote(draft: VisitNoteDraft, _actor: User): Promise<VisitNote> {
  return apiRequest<VisitNote>("/visit-notes", {
    method: "POST",
    body: JSON.stringify(draft),
  });
}

export async function updateVisitNote(
  id: string,
  updates: Partial<VisitNoteDraft>,
  _actor: User,
): Promise<VisitNote> {
  return apiRequest<VisitNote>(`/visit-notes/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}