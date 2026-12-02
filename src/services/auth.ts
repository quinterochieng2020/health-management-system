import { demoUsers } from "@/lib/clinic-demo-data";
import { ApiError, apiRequest, isMockMode } from "@/services/api";
import {
  clearAuthSession,
  readAuthSession,
  storeAuthSession,
  type AuthSession,
} from "@/services/auth-storage";
import type { ClinicRole, User } from "@/types/clinic";

interface LoginResponse {
  token?: string;
  accessToken?: string;
  user?: User;
}

function saveSession(token: string, user: User): AuthSession {
  const session = { token, user };
  storeAuthSession(session);
  return session;
}

export function getCurrentSession(): AuthSession | null {
  return readAuthSession();
}

export async function loginWithCredentials(email: string, password: string): Promise<AuthSession> {
  if (isMockMode) {
    const user = demoUsers.find((candidate) => candidate.email.toLowerCase() === email.toLowerCase());
    if (!user || password !== "demo123") {
      throw new ApiError("Use a demo profile or enter a demo email with password demo123.", 401);
    }
    return saveSession(`demo-${user.role.toLowerCase()}-session`, user);
  }

  const response = await apiRequest<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify({ email, password }),
    publicRequest: true,
  });
  const token = response.accessToken ?? response.token;
  const user = response.user;

  if (!token || !user?.id || !user.name || !user.email || !user.role) {
    throw new ApiError("The clinic service returned an incomplete sign-in response.", 502);
  }
  return saveSession(token, user);
}

export function loginWithDemoRole(role: ClinicRole): AuthSession {
  const user = demoUsers.find((candidate) => candidate.role === role);
  if (!user) throw new ApiError("That demo profile is unavailable.", 404);
  return saveSession(`demo-${role.toLowerCase()}-session`, user);
}

export function logout(): void {
  clearAuthSession();
}