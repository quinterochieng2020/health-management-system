import { apiRequest } from "@/services/api";
import type { ClinicRole, User } from "@/types/clinic";

export type UserDraft = Pick<User, "name" | "email" | "role">;

export async function getUsers(): Promise<User[]> {
  return apiRequest<User[]>("/users");
}

export async function getDoctors(): Promise<User[]> {
  return apiRequest<User[]>("/users?role=DOCTOR");
}

export async function getPatients(): Promise<User[]> {
  return apiRequest<User[]>("/users?role=PATIENT");
}

export async function createUser(draft: UserDraft, _actor: User): Promise<User> {
  return apiRequest<User>("/users", {
    method: "POST",
    body: JSON.stringify(draft),
  });
}

export async function updateUser(
  id: string,
  updates: Partial<UserDraft>,
  _actor: User,
): Promise<User> {
  return apiRequest<User>(`/users/${encodeURIComponent(id)}`, {
    method: "PATCH",
    body: JSON.stringify(updates),
  });
}

export async function deleteUser(id: string, _actor: User): Promise<void> {
  await apiRequest<unknown>(`/users/${encodeURIComponent(id)}`, { method: "DELETE" });
}

export function hasRole(user: User, role: ClinicRole): boolean {
  return user.role === role;
}