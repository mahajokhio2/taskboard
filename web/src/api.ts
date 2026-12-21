// Small wrapper around fetch for calling the API. The login cookie is sent automatically.

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public details?: Record<string, string[]>,
  ) {
    super(message);
  }
}

async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const res = await fetch(`/api${path}`, {
    method,
    credentials: "include",
    headers: body !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null as T;
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Turn field errors into a readable sentence, e.g. "password: Must be at least 8 characters".
    const details = data.details as Record<string, string[]> | undefined;
    const fields = details ? Object.entries(details).map(([k, v]) => `${k}: ${v.join(", ")}`).join("; ") : "";
    throw new ApiError(res.status, fields || data.error || `Request failed (${res.status})`, details);
  }
  return data as T;
}

/** `api.get<Board>("/boards/1")` returns a Promise of a Board. The type in <> says what the response contains. */
export const api = {
  get: <T>(path: string) => request<T>("GET", path),
  post: <T = unknown>(path: string, body: unknown = {}) => request<T>("POST", path, body),
  put: (path: string) => request<null>("PUT", path),
  patch: <T = unknown>(path: string, body: unknown) => request<T>("PATCH", path, body),
  delete: (path: string, body?: unknown) => request<null>("DELETE", path, body),
};

/** The message to show for any caught error. */
export const errorMessage = (err: unknown) => (err instanceof Error ? err.message : "Something went wrong");
