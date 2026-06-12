const API_BASE = process.env.NEXT_PUBLIC_API_BASE ?? "http://localhost:3000/api/v1";

export type ApiError = {
  error: { code: string; message: string };
};

export function getToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("tiktok_admin_token");
}

export function clearToken() {
  if (typeof window === "undefined") return;
  window.localStorage.removeItem("tiktok_admin_token");
}

export async function apiGet<T>(path: string): Promise<T> {
  const token = getToken();
  const resp = await fetch(`${API_BASE}${path}`, {
    headers: token ? { authorization: `Bearer ${token}` } : {},
    cache: "no-store",
  });
  if (!resp.ok) throw await toApiError(resp);
  return (await resp.json()) as T;
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const token = getToken();
  const resp = await fetch(`${API_BASE}${path}`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw await toApiError(resp);
  return (await resp.json()) as T;
}

export async function apiPatch<T>(path: string, body: unknown): Promise<T> {
  const token = getToken();
  const resp = await fetch(`${API_BASE}${path}`, {
    method: "PATCH",
    headers: {
      "content-type": "application/json",
      ...(token ? { authorization: `Bearer ${token}` } : {}),
    },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw await toApiError(resp);
  return (await resp.json()) as T;
}

export async function apiDelete(path: string): Promise<void> {
  const token = getToken();
  const resp = await fetch(`${API_BASE}${path}`, {
    method: "DELETE",
    headers: token ? { authorization: `Bearer ${token}` } : {},
  });
  if (!resp.ok && resp.status !== 204) throw await toApiError(resp);
}

async function toApiError(resp: Response): Promise<Error> {
  let payload: ApiError | null = null;
  try {
    payload = (await resp.json()) as ApiError;
  } catch {
    // ignore
  }
  const message = payload?.error?.message ?? `Request failed: ${resp.status}`;
  const err = new Error(message);
  (err as Error & { status?: number }).status = resp.status;
  return err;
}
