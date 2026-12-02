import { canViewPatientHistory } from "@/lib/clinic-access";
import { mockStore } from "@/services/mock-store";
import { apiRequest, ApiError, isMockMode } from "@/services/api";
import { recordAuditEvent } from "@/services/audit";
import type { Appointment, User, VisitNote } from "@/types/clinic";

export type VisitNoteDraft = Pick<
  VisitNote,
  "appointmentId" | "patientId" | "doctorId" | "diagnosis" | "clinicalNotes" | "prescription"
>;

export async function getMyVisitNotes(): Promise<VisitNote[]> {
  if (isMockMode) return mockStore.getVisitNotes();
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

  const notes = isMockMode
    ? mockStore.getVisitNotes().filter((note) => note.patientId === patientId)
    : await apiRequest<VisitNote[]>(`/visit-notes/patient/${encodeURIComponent(patientId)}`);

  for (const note of notes) {
    recordAuditEvent(doctor, "VIEWED_NOTE", "VISIT_NOTE", note.id);
  }
  return notes;
}

export async function createVisitNote(draft: VisitNoteDraft, actor: User): Promise<VisitNote> {
  if (!isMockMode) {
    return apiRequest<VisitNote>("/visit-notes", {
      method: "POST",
      body: JSON.stringify(draft),
    });
  }

  const note: VisitNote = {
    ...draft,
    id: `note-${Date.now()}`,
    createdAt: new Date().toISOString(),
  };
  mockStore.setVisitNotes([note, ...mockStore.getVisitNotes()]);
  recordAuditEvent(actor, "CREATED_NOTE", "VISIT_NOTE", note.id);
  return note;
}

export async function updateVisitNote(
  id: string,
  updates: Partial<VisitNoteDraft>,
  actor: User,
): Promise<VisitNote> {
  if (!isMockMode) {
    return apiRequest<VisitNote>(`/visit-notes/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    });
  }

  const current = mockStore.getVisitNotes().find((note) => note.id === id);
  if (!current) throw new Error("Visit note not found.");
  const note = { ...current, ...updates };
  mockStore.setVisitNotes(
    mockStore.getVisitNotes().map((item) => (item.id === id ? note : item)),
  );
  recordAuditEvent(actor, "UPDATED_NOTE", "VISIT_NOTE", note.id);
  return note;
}