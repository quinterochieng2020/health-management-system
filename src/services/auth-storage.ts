import type { ClinicRole, User } from "@/types/clinic";

const AUTH_SESSION_KEY = "clinic-portal.session.v1";
const clinicRoles: ClinicRole[] = ["PATIENT", "DOCTOR", "RECEPTIONIST", "ADMIN"];

export interface AuthSession {
  token: string;
  user: User;
}

function isAuthSession(value: unknown): value is AuthSession {
  if (typeof value !== "object" || value === null) return false;
  const candidate = value as { token?: unknown; user?: unknown };
  if (typeof candidate.token !== "string" || typeof candidate.user !== "object" || !candidate.user) {
    return false;
  }
  const user = candidate.user as Partial<User>;
  return (
    typeof user.id === "string" &&
    typeof user.name === "string" &&
    typeof user.email === "string" &&
    typeof user.role === "string" &&
    clinicRoles.includes(user.role as ClinicRole)
  );
}

export function readAuthSession(): AuthSession | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(AUTH_SESSION_KEY);
    if (!stored) return null;
    const value: unknown = JSON.parse(stored);
    return isAuthSession(value) ? value : null;
  } catch {
    return null;
  }
}

export function storeAuthSession(session: AuthSession): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(AUTH_SESSION_KEY, JSON.stringify(session));
}

export function clearAuthSession(): void {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem(AUTH_SESSION_KEY);
}

export function getStoredAccessToken(): string | null {
  return readAuthSession()?.token ?? null;
}