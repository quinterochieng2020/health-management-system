import { apiRequest } from "@/services/api";
import type { AuditLog } from "@/types/clinic";

export async function getAuditLogs(): Promise<AuditLog[]> {
  return apiRequest<AuditLog[]>("/audit-logs");
}