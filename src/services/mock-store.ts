import { demoAppointments, demoAuditLogs, demoUsers, demoVisitNotes } from "@/lib/clinic-demo-data";
import type { Appointment, AuditLog, User, VisitNote } from "@/types/clinic";

let appointments = [...demoAppointments];
let auditLogs = [...demoAuditLogs];
let users = [...demoUsers];
let visitNotes = [...demoVisitNotes];

export const mockStore = {
  getAppointments(): Appointment[] {
    return [...appointments];
  },
  setAppointments(next: Appointment[]): void {
    appointments = [...next];
  },
  getAuditLogs(): AuditLog[] {
    return [...auditLogs];
  },
  addAuditLog(log: AuditLog): void {
    auditLogs = [log, ...auditLogs];
  },
  getUsers(): User[] {
    return [...users];
  },
  setUsers(next: User[]): void {
    users = [...next];
  },
  getVisitNotes(): VisitNote[] {
    return [...visitNotes];
  },
  setVisitNotes(next: VisitNote[]): void {
    visitNotes = [...next];
  },
};