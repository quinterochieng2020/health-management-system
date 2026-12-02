import { describe, expect, it } from "vitest";

import { canAccessSection, canViewPatientHistory, getSectionsForRole } from "@/lib/clinic-access";
import type { Appointment } from "@/types/clinic";

const assignedAppointment: Appointment = {
  id: "apt-1001",
  patientId: "user-patient-01",
  patientName: "Hannah Clarke",
  doctorId: "user-doctor-01",
  doctorName: "Dr. Elena Hart",
  dateTime: "2026-12-03T09:15:00.000Z",
  reason: "Follow-up consultation",
  status: "CONFIRMED",
};

describe("clinic role boundaries", () => {
  it("keeps clinical history and notes out of receptionist navigation", () => {
    const receptionistSections = getSectionsForRole("RECEPTIONIST");

    expect(receptionistSections).toEqual(["overview", "queue"]);
    expect(canAccessSection("RECEPTIONIST", "history")).toBe(false);
    expect(canAccessSection("RECEPTIONIST", "patients")).toBe(false);
  });

  it("does not give patients access to audit records", () => {
    expect(canAccessSection("PATIENT", "audit")).toBe(false);
  });

  it("allows a doctor to view history only for an assigned patient", () => {
    expect(
      canViewPatientHistory("DOCTOR", "user-doctor-01", "user-patient-01", [assignedAppointment]),
    ).toBe(true);
    expect(
      canViewPatientHistory("DOCTOR", "user-doctor-02", "user-patient-01", [assignedAppointment]),
    ).toBe(false);
    expect(
      canViewPatientHistory("RECEPTIONIST", "user-doctor-01", "user-patient-01", [assignedAppointment]),
    ).toBe(false);
  });

  it("gives audit records to admins", () => {
    expect(canAccessSection("ADMIN", "audit")).toBe(true);
  });
});