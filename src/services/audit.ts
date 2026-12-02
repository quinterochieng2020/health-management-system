import { demoAuditLogs } from "@/lib/clinic-demo-data";
import { apiRequest, isMockMode } from "@/services/api";
import { mockStore } from "@/services/mock-store";
import type { AuditAction, AuditLog, ClinicRole, User } from "@/types/clinic";

export async function getAuditLogs(): Promise<AuditLog[]> {
  if (isMockMode) return mockStore.getAuditLogs();
  return apiRequest<AuditLog[]>("/audit-logs");
}

export function recordAuditEvent(
  actor: User,
  action: AuditAction,
  resourceType: AuditLog["resourceType"],
  resourceId: string,
): void {
  if (!isMockMode) return;
  mockStore.addAuditLog({
    id: `audit-${Date.now()}`,
    actorId: actor.id,
    actorName: actor.name,
    actorRole: actor.role as ClinicRole,
    action,
    resourceType,
    resourceId,
    timestamp: new Date().toISOString(),
  });
}

export function getDemoAuditLogs(): AuditLog[] {
  return [...demoAuditLogs];
}