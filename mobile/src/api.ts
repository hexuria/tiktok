import { Platform } from "react-native";

// API_BASE is read at build time. For iOS sim and Android emulator
// pointing at a backend on the host machine, this is:
//   - iOS simulator: http://localhost:3000
//   - Android emulator: http://10.0.2.2:3000
// For a real device, set it to the LAN IP of the backend host.

const DEV_API_BASE_IOS = "http://localhost:3000/api/v1";
const DEV_API_BASE_ANDROID = "http://10.0.2.2:3000/api/v1";

export const API_BASE = __DEV__
  ? Platform.OS === "android"
    ? DEV_API_BASE_ANDROID
    : DEV_API_BASE_IOS
  : DEV_API_BASE_IOS;

export type ApiError = { error: { code: string; message: string } };

let tokenRef: string | null = null;

export function setToken(token: string | null) {
  tokenRef = token;
}

export function getToken(): string | null {
  return tokenRef;
}

export async function api<T>(
  method: string,
  path: string,
  body?: unknown,
  options?: { raw?: boolean }
): Promise<T> {
  const url = `${API_BASE}${path}`;
  const headers: Record<string, string> = {
    "content-type": "application/json",
  };
  if (tokenRef) {
    headers["Authorization"] = `Bearer ${tokenRef}`;
  }

  const init: RequestInit = {
    method,
    headers,
  };
  if (body !== undefined) {
    init.body = JSON.stringify(body);
  }

  const resp = await fetch(url, init);
  if (!resp.ok) {
    let payload: ApiError | null = null;
    try {
      payload = (await resp.json()) as ApiError;
    } catch {
      // ignore
    }
    const message = payload?.error?.message ?? `Request failed: ${resp.status}`;
    const err = new Error(message);
    (err as Error & { status?: number }).status = resp.status;
    throw err;
  }

  if (resp.status === 204) {
    return undefined as T;
  }

  if (options?.raw) {
    return (await resp.blob()) as T;
  }
  return (await resp.json()) as T;
}

export const apiGet = <T,>(path: string) => api<T>("GET", path);
export const apiPost = <T,>(path: string, body: unknown) =>
  api<T>("POST", path, body);
export const apiPatch = <T,>(path: string, body: unknown) =>
  api<T>("PATCH", path, body);

export async function uploadToUrl(
  url: string,
  body: Blob | ArrayBuffer | Uint8Array,
  contentType: string
): Promise<void> {
  const resp = await fetch(url, {
    method: "PUT",
    headers: { "content-type": contentType },
    body,
  });
  if (!resp.ok) {
    throw new Error(`Upload failed: ${resp.status}`);
  }
}
