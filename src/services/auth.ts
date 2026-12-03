import { ApiError, apiRequest } from "@/services/api";
import {
  clearAuthSession,
  readAuthSession,
  storeAuthSession,
  type AuthSession,
} from "@/services/auth-storage";
import type { User } from "@/types/clinic";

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

export function logout(): void {
  clearAuthSession();
}