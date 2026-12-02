import { clearAuthSession, getStoredAccessToken } from "@/services/auth-storage";

const configuredApiUrl = import.meta.env["VITE_API_BASE_URL"]?.trim() ?? "";
export const apiBaseUrl = configuredApiUrl.replace(/\/+$/, "");
const mockFlag = import.meta.env["VITE_USE_MOCK_DATA"];

export const isMockMode =
  mockFlag === "true" || (mockFlag !== "false" && apiBaseUrl.length === 0);

export class ApiError extends Error {
  readonly status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface ApiRequestOptions extends RequestInit {
  publicRequest?: boolean;
}

function readErrorMessage(payload: unknown, fallback: string): string {
  if (typeof payload !== "object" || payload === null || !("message" in payload)) {
    return fallback;
  }
  const message = payload.message;
  if (typeof message === "string") return message;
  if (Array.isArray(message) && message.every((item) => typeof item === "string")) {
    return message.join(" · ");
  }
  return fallback;
}

export async function apiRequest<T>(
  path: string,
  options: ApiRequestOptions = {},
): Promise<T> {
  const { publicRequest = false, ...requestOptions } = options;
  const headers = new Headers(requestOptions.headers);
  headers.set("Accept", "application/json");

  if (requestOptions.body && !(requestOptions.body instanceof FormData)) {
    headers.set("Content-Type", "application/json");
  }

  const token = publicRequest ? null : getStoredAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);

  const response = await fetch(`${apiBaseUrl}${path}`, {
    ...requestOptions,
    headers,
  });
  const responseText = await response.text();
  let payload: unknown = null;

  if (responseText) {
    try {
      payload = JSON.parse(responseText) as unknown;
    } catch {
      payload = responseText;
    }
  }

  if (response.status === 401) clearAuthSession();
  if (!response.ok) {
    const fallback = response.status === 403 ? "You don't have access to this information." : response.statusText;
    throw new ApiError(readErrorMessage(payload, fallback || "The request could not be completed."), response.status);
  }

  return payload as T;
}