import { mockStore } from "@/services/mock-store";
import { apiRequest, ApiError, isMockMode } from "@/services/api";
import { recordAuditEvent } from "@/services/audit";
import type { ClinicRole, User } from "@/types/clinic";

export type UserDraft = Pick<User, "name" | "email" | "role">;

export async function getUsers(): Promise<User[]> {
  if (isMockMode) return mockStore.getUsers();
  return apiRequest<User[]>("/users");
}

export async function getDoctors(): Promise<User[]> {
  if (isMockMode) return mockStore.getUsers().filter((user) => user.role === "DOCTOR");
  return apiRequest<User[]>("/users?role=DOCTOR");
}

export async function getPatients(): Promise<User[]> {
  if (isMockMode) return mockStore.getUsers().filter((user) => user.role === "PATIENT");
  return apiRequest<User[]>("/users?role=PATIENT");
}

export async function createUser(draft: UserDraft, actor: User): Promise<User> {
  if (!isMockMode) {
    return apiRequest<User>("/users", {
      method: "POST",
      body: JSON.stringify(draft),
    });
  }
  if (mockStore.getUsers().some((user) => user.email.toLowerCase() === draft.email.toLowerCase())) {
    throw new ApiError("A user with that email already exists.", 409);
  }
  const user: User = { ...draft, id: `user-${Date.now()}` };
  mockStore.setUsers([user, ...mockStore.getUsers()]);
  recordAuditEvent(actor, "UPDATED_USER", "USER", user.id);
  return user;
}

export async function updateUser(
  id: string,
  updates: Partial<UserDraft>,
  actor: User,
): Promise<User> {
  if (!isMockMode) {
    return apiRequest<User>(`/users/${encodeURIComponent(id)}`, {
      method: "PATCH",
      body: JSON.stringify(updates),
    });
  }
  const current = mockStore.getUsers().find((user) => user.id === id);
  if (!current) throw new ApiError("User not found.", 404);
  const user = { ...current, ...updates };
  mockStore.setUsers(mockStore.getUsers().map((item) => (item.id === id ? user : item)));
  recordAuditEvent(actor, "UPDATED_USER", "USER", id);
  return user;
}

export async function deleteUser(id: string, actor: User): Promise<void> {
  if (!isMockMode) {
    await apiRequest<unknown>(`/users/${encodeURIComponent(id)}`, { method: "DELETE" });
    return;
  }
  mockStore.setUsers(mockStore.getUsers().filter((user) => user.id !== id));
  recordAuditEvent(actor, "DELETED_USER", "USER", id);
}

export function hasRole(user: User, role: ClinicRole): boolean {
  return user.role === role;
}